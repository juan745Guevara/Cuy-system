"""formato_unas.py — Aplica el formato de la UNAS al documento que genera build.mjs y produce los entregables.

Formato: "Normas de redacción y presentación de documentos científicos" (Resolución N.º 067-2021-CU-R-UNAS):
Times New Roman 12, interlineado 1,5 sin espacio anterior, sangría de 1,27 cm, hoja A4 con márgenes de
3 cm (superior e izquierdo) y 2 cm (derecho e inferior), capítulos en página nueva, centrados, en negrita,
en mayúsculas y numerados en romanos, número de página arriba a la derecha desde la Introducción (sin
imprimirlo en la primera página de cada capítulo), título de las tablas encima («Tabla N.») y de las
figuras debajo («Figura N.»), e índices de contenido, tablas y figuras.

Entrada: el .docx que escribe pandoc en build.mjs (lo llama este script al final).
Salidas:
  - ENTREGABLE_FINAL.docx                       (se reemplaza la entrada) documento completo, capítulos I a VIII y anexos
  - entrega_03/ENTREGABLE3_CuySystem.docx       Entregable 3: capítulo V (GUI) y referencias
  - entrega_04/ENTREGABLE4_CuySystem.docx       Entregable 4: subcapítulos 3.4 a 3.8 y capítulos VI a VIII

Datos de la carátula: tools/caratula.json. Títulos de las tablas: tools/titulos_tablas.json (por apartado).
Requiere Python 3 y lxml (pip install lxml).

Uso: python tools/formato_unas.py ENTREGABLE_FINAL.docx
"""
import copy
import json
import os
import re
import shutil
import sys
import tempfile
import zipfile

try:
    from lxml import etree
except ImportError:
    sys.exit('Falta la librería lxml. Instálela con: pip install lxml')

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

# Enlaces que se citan en las páginas de presentación de los entregables 3 y 4.
REPO = 'https://github.com/juan745Guevara/Cuy-system'
FIGMA = 'https://www.figma.com/design/cMLTMaUL7Gae391lrUI8w2'
FIGMA_PROTO = 'https://www.figma.com/proto/cMLTMaUL7Gae391lrUI8w2'

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'
NS = {'w': W, 'r': R, 'wp': WP}
XML_SPACE = '{http://www.w3.org/XML/1998/namespace}space'
CM = 567  # twips por centímetro
ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']


def q(tag):
    p, t = tag.split(':')
    return '{%s}%s' % (NS[p], t)


# ------------------------------------------------------------------------------------------------
# Utilidades XML
# ------------------------------------------------------------------------------------------------
def E(tag, attrs=None, *children):
    el = etree.Element(q(tag))
    for k, v in (attrs or {}).items():
        el.set(q(k), str(v))
    for c in children:
        el.append(c)
    return el


def run(text, bold=False, italic=False, size=None, style=None):
    rpr = E('w:rPr')
    if style:
        rpr.append(E('w:rStyle', {'w:val': style}))
    if bold:
        rpr.append(E('w:b')); rpr.append(E('w:bCs'))
    if italic:
        rpr.append(E('w:i')); rpr.append(E('w:iCs'))
    if size:
        rpr.append(E('w:sz', {'w:val': size * 2})); rpr.append(E('w:szCs', {'w:val': size * 2}))
    r = E('w:r', None, rpr)
    t = E('w:t'); t.text = text; t.set(XML_SPACE, 'preserve')
    r.append(t)
    return r


def campo(instr, resultado, bold=False, dirty=False):
    """Campo de Word (índice o numeración SEQ) con su resultado ya calculado."""
    def marca(tipo):
        a = {'w:fldCharType': tipo}
        if tipo == 'begin' and dirty:
            a['w:dirty'] = 'true'
        r = E('w:r'); r.append(E('w:fldChar', a)); return r
    ins = E('w:r'); it = E('w:instrText'); it.text = ' %s ' % instr; it.set(XML_SPACE, 'preserve'); ins.append(it)
    cuerpo = [run(resultado, bold=bold)] if isinstance(resultado, str) else list(resultado)
    return [marca('begin'), ins, marca('separate')] + cuerpo + [marca('end')]


def para(style=None, jc=None, runs=(), spacing=None, keep_next=False, page_break_before=False):
    ppr = E('w:pPr')
    if style:
        ppr.append(E('w:pStyle', {'w:val': style}))
    if keep_next:
        ppr.append(E('w:keepNext'))
    if page_break_before:
        ppr.append(E('w:pageBreakBefore'))
    if spacing:
        ppr.append(E('w:spacing', spacing))
    if jc:
        ppr.append(E('w:jc', {'w:val': jc}))
    p = E('w:p', None, ppr)
    for r in runs:
        p.append(r)
    return p


def texto(p):
    return ''.join(t.text or '' for t in p.iter(q('w:t')))


def estilo(p):
    s = p.find('w:pPr/w:pStyle', NS)
    return s.get(q('w:val')) if s is not None else None


def poner_estilo(p, val):
    ppr = p.find('w:pPr', NS)
    if ppr is None:
        ppr = E('w:pPr'); p.insert(0, ppr)
    s = ppr.find('w:pStyle', NS)
    if s is None:
        s = E('w:pStyle'); ppr.insert(0, s)
    s.set(q('w:val'), val)


def vaciar(p):
    for c in list(p):
        if c.tag != q('w:pPr'):
            p.remove(c)


# El esquema de Word exige un orden fijo de los hijos de pPr y tblPr.
ORDEN_PPR = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr',
             'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap',
             'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid',
             'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection',
             'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange']
ORDEN_TBLPR = ['tblStyle', 'tblpPr', 'tblOverlap', 'bidiVisual', 'tblStyleRowBandSize', 'tblStyleColBandSize', 'tblW',
               'jc', 'tblCellSpacing', 'tblInd', 'tblBorders', 'shd', 'tblLayout', 'tblCellMar', 'tblLook',
               'tblCaption', 'tblDescription']


ORDEN_SETTINGS = (
    'writeProtection view zoom removePersonalInformation removeDateAndTime doNotDisplayPageBoundaries '
    'displayBackgroundShape printPostScriptOverText printFractionalCharacterWidth printFormsData embedTrueTypeFonts '
    'embedSystemFonts saveSubsetFonts saveFormsData mirrorMargins alignBordersAndEdges bordersDoNotSurroundHeader '
    'bordersDoNotSurroundFooter gutterAtTop hideSpellingErrors hideGrammaticalErrors activeWritingStyle proofState '
    'formsDesign attachedTemplate linkStyles stylePaneFormatFilter stylePaneSortMethod documentType mailMerge '
    'revisionView trackRevisions doNotTrackMoves doNotTrackFormatting documentProtection autoFormatOverride '
    'styleLockTheme styleLockQFSet defaultTabStop autoHyphenation consecutiveHyphenLimit hyphenationZone '
    'doNotHyphenateCaps showEnvelope summaryLength clickAndTypeStyle defaultTableStyle evenAndOddHeaders '
    'bookFoldRevPrinting bookFoldPrinting bookFoldPrintingSheets drawingGridHorizontalSpacing '
    'drawingGridVerticalSpacing displayHorizontalDrawingGridEvery displayVerticalDrawingGridEvery '
    'doNotUseMarginsForDrawingGridOrigin drawingGridHorizontalOrigin drawingGridVerticalOrigin doNotShadeFormData '
    'noPunctuationKerning characterSpacingControl printTwoOnOne strictFirstAndLastChars noLineBreaksAfter '
    'noLineBreaksBefore savePreviewPicture doNotValidateAgainstSchema saveInvalidXml ignoreMixedContent '
    'alwaysShowPlaceholderText doNotDemarcateInvalidXml saveXmlDataOnly useXSLTWhenSaving saveThroughXslt '
    'showXMLTags alwaysMergeEmptyNamespace updateFields hdrShapeDefaults footnotePr endnotePr compat docVars rsids '
    'mathPr attachedSchema themeFontLang clrSchemeMapping doNotIncludeSubdocsInStats doNotAutoCompressPictures '
    'forceUpgrade captions readModeInkLockDown smartTagType schemaLibrary shapeDefaults doNotEmbedSmartTags '
    'decimalSymbol listSeparator').split()


def ordenar_todos_ppr(raiz):
    """Pandoc a veces escribe los hijos de pPr fuera del orden del esquema (p. ej. numPr antes que pStyle)."""
    for ppr in raiz.iter(q('w:pPr')):
        ordenar(ppr, ORDEN_PPR)


def ordenar(el, orden):
    vistos = {}
    for k in list(el):
        vistos[k.tag.split('}')[1]] = k  # si hay duplicados, gana el último
        el.remove(k)
    for nombre in sorted(vistos, key=lambda n: orden.index(n) if n in orden else 999):
        el.append(vistos[nombre])


def borde(tag, sz):
    return E(tag, {'w:val': 'single', 'w:sz': sz, 'w:space': 0, 'w:color': '000000'})


def bordes_tabla():
    return E('w:tblBorders', None, borde('w:top', 8), E('w:left', {'w:val': 'nil'}), borde('w:bottom', 8),
             E('w:right', {'w:val': 'nil'}), borde('w:insideH', 4), E('w:insideV', {'w:val': 'nil'}))


# ------------------------------------------------------------------------------------------------
# 1. Cuerpo del documento con formato UNAS (común a los tres archivos)
# ------------------------------------------------------------------------------------------------
def preparar_cuerpo(doc_tree, titulos):
    body = doc_tree.getroot().find('w:body', NS)

    # Carátula e índice de pandoc: se reemplazan por los de este script.
    for el in list(body):
        if el.tag == q('w:p') and estilo(el) == 'Heading1':
            break
        if el.tag != q('w:sectPr'):
            body.remove(el)

    # Títulos: capítulos «I. INTRODUCCIÓN»; subcapítulos «1.1. Título».
    for p in body.iter(q('w:p')):
        st = estilo(p)
        if st not in ('Heading1', 'Heading2', 'Heading3', 'Heading4'):
            continue
        runs = p.findall('w:r', NS)
        num = None
        rs = runs[0].find('w:rPr/w:rStyle', NS) if runs else None
        if rs is not None and rs.get(q('w:val')) == 'SectionNumber':
            num = texto(runs[0])
        resto = (texto(p)[len(num):] if num else texto(p)).strip()
        p.set('data-apartado', resto)
        vaciar(p)
        if st == 'Heading1':
            p.append(run('%s. %s' % (ROMANOS[int(num)], resto.upper()) if num else resto.upper()))
        else:
            p.append(run('%s. %s' % (num, resto) if num else resto))

    # Tablas: título encima, bordes horizontales y texto de celda en 10 pt.
    apartado, usados = '', {}
    for el in list(body.iter(q('w:p'), q('w:tbl'))):
        if el.tag == q('w:p'):
            if el.get('data-apartado') is not None:
                apartado = el.get('data-apartado')
            continue
        tbl = el
        if tbl.getparent().tag != q('w:body'):
            continue
        previo = tbl.getprevious()
        texto_previo = texto(previo).strip() if previo is not None else ''
        if previo is not None and estilo(previo) == 'TableCaption':  # tabla con «Table: título» en el Markdown
            titulo = texto_previo
            tbl.getparent().remove(previo)
        else:
            lista = titulos.get(apartado, [])
            i = usados.get(apartado, 0)
            m = re.match(r'^([a-z_]+)\s+[—-]+\s+', texto_previo)
            if i < len(lista):
                titulo = lista[i]
            elif m:
                titulo = 'Diccionario de datos de la tabla %s' % m.group(1)
            elif previo is not None and len(texto_previo) < 40 and texto_previo and not texto_previo.endswith(':'):
                titulo = 'Endpoints de la API REST: %s' % texto_previo
            else:
                titulo = apartado
            usados[apartado] = i + 1
        tpr = tbl.find('w:tblPr', NS)
        for viejo in tpr.findall('w:tblBorders', NS) + tpr.findall('w:tblCellMar', NS):
            tpr.remove(viejo)
        tpr.append(bordes_tabla())
        tpr.append(E('w:tblCellMar', None, E('w:left', {'w:w': 85, 'w:type': 'dxa'}),
                     E('w:right', {'w:w': 85, 'w:type': 'dxa'})))
        ordenar(tpr, ORDEN_TBLPR)
        for i, tr in enumerate(tbl.findall('w:tr', NS)):
            for p in tr.iter(q('w:p')):
                poner_estilo(p, 'TablaTexto')
                if i == 0:
                    for r in p.findall('w:r', NS):
                        rpr = r.find('w:rPr', NS)
                        if rpr is None:
                            rpr = E('w:rPr'); r.insert(0, rpr)
                        if rpr.find('w:b', NS) is None:
                            rpr.append(E('w:b')); rpr.append(E('w:bCs'))
            if i == 0:
                for tc in tr.findall('w:tc', NS):
                    tcpr = tc.find('w:tcPr', NS)
                    if tcpr is None:
                        tcpr = E('w:tcPr'); tc.insert(0, tcpr)
                    tcpr.append(E('w:shd', {'w:val': 'clear', 'w:color': 'auto', 'w:fill': 'E7E6E6'}))
        tit = para('TituloTabla', keep_next=True)
        tit.set('data-tipo', 'tabla'); tit.set('data-titulo', titulo)
        tbl.addprevious(tit)

    # Figuras: imagen centrada y título debajo.
    for p in list(body.iter(q('w:p'))):
        if estilo(p) == 'ImageCaption':
            m = re.match(r'^Figura\s+\d+\.\s*(.*)$', texto(p), re.S)
            titulo = m.group(1) if m else texto(p)
            vaciar(p)
            poner_estilo(p, 'TituloFigura')
            p.set('data-tipo', 'figura'); p.set('data-titulo', titulo)
        elif estilo(p) == 'CaptionedFigure':
            poner_estilo(p, 'FiguraImagen')

    # Viñetas fuera de tablas: estilo propio con interlineado 1,5.
    for p in body.iter(q('w:p')):
        if estilo(p) == 'Compact' and p.getparent().tag != q('w:tc'):
            poner_estilo(p, 'Lista')

    # Los marcadores de pandoc no se necesitan (el índice crea los suyos) y estorban al recortar capítulos.
    for bm in list(body.iter(q('w:bookmarkStart'))) + list(body.iter(q('w:bookmarkEnd'))):
        bm.getparent().remove(bm)
    return body


# ------------------------------------------------------------------------------------------------
# 2. Carátula, índices y secciones
# ------------------------------------------------------------------------------------------------
def sectpr(preliminar=False, numerar=False, ultima=False):
    s = E('w:sectPr')
    if numerar:
        s.append(E('w:headerReference', {'w:type': 'default', 'r:id': 'rIdHdrNum'}))
        s.append(E('w:headerReference', {'w:type': 'first', 'r:id': 'rIdHdrVacio'}))
    if preliminar:
        s.append(E('w:headerReference', {'w:type': 'default', 'r:id': 'rIdHdrVacio'}))
    if not ultima:
        s.append(E('w:type', {'w:val': 'nextPage'}))
    s.append(E('w:pgSz', {'w:w': 11906, 'w:h': 16838}))
    s.append(E('w:pgMar', {'w:top': 3 * CM, 'w:left': 3 * CM, 'w:right': 2 * CM, 'w:bottom': 2 * CM,
                           'w:header': 2 * CM, 'w:footer': CM, 'w:gutter': 0}))
    if numerar:
        s.append(E('w:pgNumType', {'w:start': 1}))
    s.append(E('w:titlePg'))
    return s


def caratula(c, subtitulo, linea):
    esp = lambda antes=0, despues=0: {'w:before': antes, 'w:after': despues, 'w:line': 276, 'w:lineRule': 'auto'}
    P = lambda runs, s: para('Portada', 'center', runs, s)
    out = [
        P([run(c['institucion'].upper(), bold=True, size=18)], esp(567, 120)),
        P([run(c['facultad'].upper(), bold=True, size=15)], esp(0, 120)),
        P([run(c['departamento'].upper(), bold=True, size=14)], esp(0, 360)),
    ]
    logo = P([], esp(0, 360)); logo.set('data-logo', '1'); out.append(logo)
    out += [
        P([run(c['titulo'].upper(), bold=True)], esp(0, 240)),
        P([run(subtitulo)], esp()),
        P([run(linea)], esp(0, 480)),
        P([run('Curso: ', bold=True), run(c['curso'])], esp()),
        P([run('Docente: ', bold=True), run(c['docente'].upper())], esp()),
        P([run('Semestre académico: ', bold=True), run(c['semestre'])], esp(0, 360)),
        P([run('Integrantes', bold=True)], esp(0, 60)),
    ]
    out += [P([run(a.upper())], esp()) for a in c['autores']]
    lugar = c.get('lugar', 'Tingo María — Perú').replace('—', '–')
    out += [P([run(lugar)], esp(1100, 0)), P([run(c['fecha'])], esp())]
    return out


def pagina_indice(titulo, instr, columna, aviso):
    return [
        para('TituloIndice', 'center', [run(titulo)], page_break_before=True),
        para('IndiceCabecera', None, [run(columna, bold=True), E('w:r', None, E('w:tab')), run('Página', bold=True)]),
        para('IndiceCuerpo', None, campo(instr, [run(aviso, italic=True)], dirty=True)),
    ]


def numerar_tablas_y_figuras(cont):
    nt = nf = 0
    for p in cont.iter(q('w:p')):
        tipo = p.get('data-tipo')
        if not tipo:
            continue
        titulo = p.get('data-titulo')
        del p.attrib['data-tipo']; del p.attrib['data-titulo']
        if tipo == 'tabla':
            nt += 1
            p.extend([run('Tabla ', bold=True)] + campo('SEQ Tabla \\* ARABIC', str(nt), bold=True) +
                     [run('.', bold=True), run(' ' + titulo)])
        else:
            nf += 1
            p.extend([run('Figura ', bold=True)] + campo('SEQ Figura \\* ARABIC', str(nf), bold=True) +
                     [run('.', bold=True), run(' ' + titulo)])
    for p in cont.iter(q('w:p')):
        if 'data-apartado' in p.attrib:
            del p.attrib['data-apartado']
    return nt, nf


def ensamblar(cuerpo_base, seleccionar, c, subtitulo, linea, presentacion=None):
    contenido = (presentacion() if presentacion else []) + seleccionar(
        [e for e in copy.deepcopy(cuerpo_base) if e.tag != q('w:sectPr')])
    tmp = E('w:body')
    for e in contenido:
        tmp.append(e)
    nt, nf = numerar_tablas_y_figuras(tmp)
    contenido = list(tmp)

    b = E('w:body')
    previa = caratula(c, subtitulo, linea)
    previa += pagina_indice('ÍNDICE', 'TOC \\o "1-3" \\h \\z \\u', 'Contenido',
                            'Índice pendiente de actualizar: en Word, clic derecho sobre él > Actualizar campos.')
    if nt:
        previa += pagina_indice('ÍNDICE DE TABLAS', 'TOC \\h \\z \\c "Tabla"', 'Tabla',
                                'Índice de tablas pendiente de actualizar.')
    if nf:
        previa += pagina_indice('ÍNDICE DE FIGURAS', 'TOC \\h \\z \\c "Figura"', 'Figura',
                                'Índice de figuras pendiente de actualizar.')
    fin = para(); fin.find('w:pPr', NS).append(sectpr(preliminar=True))
    previa.append(fin)
    for e in previa:
        b.append(e)

    # Cada capítulo en una sección nueva: la primera página no imprime el número.
    primero, pendiente = True, []
    for e in contenido:
        if e.tag == q('w:p') and estilo(e) == 'Heading1' and pendiente:
            corte = para(); corte.find('w:pPr', NS).append(sectpr(numerar=primero))
            primero = False
            for x in pendiente:
                b.append(x)
            b.append(corte)
            pendiente = []
        pendiente.append(e)
    for x in pendiente:
        b.append(x)
    b.append(sectpr(numerar=primero, ultima=True))
    return b, nt, nf


def capitulos(romanos, desde_subcapitulo=None):
    """Selecciona capítulos completos (p. ej. {'V'}) o un capítulo desde un subcapítulo ({'III': 4})."""
    desde_subcapitulo = desde_subcapitulo or {}

    def f(els):
        out, cap, sub, dentro = [], None, None, False
        for e in els:
            if e.tag == q('w:p') and estilo(e) == 'Heading1':
                cap, sub = texto(e).split('.')[0], None
                dentro = cap in romanos or cap in desde_subcapitulo
                if dentro:
                    out.append(e)
                continue
            if e.tag == q('w:p') and estilo(e) == 'Heading2' and cap in desde_subcapitulo:
                m = re.match(r'^(\d+)\.(\d+)\.', texto(e))
                sub = int(m.group(2)) if m else None
            if not dentro:
                continue
            if cap in desde_subcapitulo and (sub is None or sub < desde_subcapitulo[cap]):
                continue
            out.append(e)
        return out
    return f


def todo(els):
    return els


# ------------------------------------------------------------------------------------------------
# 3. Páginas de presentación de los entregables 3 y 4
# ------------------------------------------------------------------------------------------------
def tabla_simple(filas, anchos, titulo):
    tbl = E('w:tbl')
    tpr = E('w:tblPr', None, E('w:tblW', {'w:type': 'pct', 'w:w': 5000}), bordes_tabla(),
            E('w:tblLayout', {'w:type': 'fixed'}))
    tbl.append(tpr)
    grid = E('w:tblGrid')
    for a in anchos:
        grid.append(E('w:gridCol', {'w:w': a}))
    tbl.append(grid)
    for i, fila in enumerate(filas):
        tr = E('w:tr')
        if i == 0:
            tr.append(E('w:trPr', None, E('w:tblHeader')))
        for j, celda in enumerate(fila):
            tcpr = E('w:tcPr', None, E('w:tcW', {'w:w': anchos[j], 'w:type': 'dxa'}))
            if i == 0:
                tcpr.append(E('w:shd', {'w:val': 'clear', 'w:color': 'auto', 'w:fill': 'E7E6E6'}))
            tr.append(E('w:tc', None, tcpr, para('TablaTexto', None, [run(celda, bold=(i == 0))])))
        tbl.append(tr)
    tit = para('TituloTabla', keep_next=True)
    tit.set('data-tipo', 'tabla'); tit.set('data-titulo', titulo)
    return [tit, tbl]


def h1(t):
    return para('Heading1', None, [run(t)])


def parrafo(t, primero=False):
    return para('FirstParagraph' if primero else 'BodyText', None, [run(t)])


def presentacion_e3():
    out = [h1('PRESENTACIÓN DEL ENTREGABLE 3'),
           parrafo('Este documento corresponde al Entregable 3 del trabajo final del curso Diseño Detallado de Software '
                   '(Unidad III: Diseño de interfaz de usuario). Presenta el diseño de la interfaz gráfica de usuario de '
                   'Cuy-System y constituye la sección 5 del documento de diseño detallado; por eso conserva la numeración '
                   'de esa sección (capítulo V), de modo que cada apartado pueda ubicarse en el documento final.', True),
           parrafo('El diseño aplica las leyes de la Gestalt y las heurísticas de Nielsen, cumple el nivel AA de las pautas '
                   'WCAG 2.1 y se adapta a computadora, tableta y teléfono. El prototipo interactivo está publicado en Figma '
                   'y la interfaz implementada puede revisarse en el repositorio del proyecto.')]
    out += tabla_simple([
        ['Producto', 'Ubicación'],
        ['Documento del Entregable 3', 'Este documento (capítulo V)'],
        ['Prototipo interactivo (archivo de diseño)', FIGMA],
        ['Prototipo navegable (modo presentación)', FIGMA_PROTO],
        ['Interfaz implementada (código fuente)', REPO + ' (carpeta frontend)'],
    ], [3000, 6063], 'Productos del Entregable 3')
    out += tabla_simple([
        ['#', 'Elemento solicitado', 'Dónde se cumple'],
        ['1', 'Principios de usabilidad (Gestalt y Nielsen)', '5.1'],
        ['2', 'Diagrama de navegación', '5.2'],
        ['3', 'Prototipos de baja resolución', '5.3.1'],
        ['4', 'Prototipos de alta resolución', '5.3.2'],
        ['5', 'Guía de estilo', '5.4'],
        ['6', 'Accesibilidad (WCAG 2.1)', '5.5'],
        ['7', 'Localización e internacionalización', '5.6'],
        ['8', 'Responsividad', '5.3.3'],
        ['9', 'Justificación de decisiones', 'Columnas de motivo y efecto de cada tabla de la sección 5'],
    ], [500, 4800, 3763], 'Correspondencia entre los elementos solicitados y el contenido')
    return out


def presentacion_e4():
    out = [h1('PRESENTACIÓN DEL ENTREGABLE 4'),
           parrafo('Este documento corresponde al Entregable 4 del trabajo final del curso Diseño Detallado de Software '
                   '(Unidad IV: Diseño de aplicación, integración y calidad). Reúne los elementos que esta unidad agrega al '
                   'documento de diseño detallado: el diagrama de clases de diseño, los diagramas de secuencia, la asignación '
                   'de responsabilidades (GRASP), los patrones de diseño, la coherencia entre las tres perspectivas, la '
                   'evaluación ISO/IEC 25010, la prueba de concepto y las conclusiones. Conserva la numeración del documento '
                   'final (subcapítulos 3.4 a 3.8 y capítulos VI a VIII) para que cada apartado pueda ubicarse en él.', True),
           parrafo('El documento completo e integrado (capítulos I a VIII y anexos) se entrega como entregable final. El '
                   'repositorio de código funcional materializa el diseño en todas las capas, y sus pruebas automatizadas '
                   'se ejecutan en la integración continua en cada pull request.')]
    out += tabla_simple([
        ['Producto', 'Ubicación'],
        ['Documento completo integrado', 'Entregable final (capítulos I a VIII y anexos)'],
        ['Elementos de la Unidad IV', 'Este documento'],
        ['Repositorio de código fuente', REPO],
        ['Prototipo interactivo', FIGMA],
        ['Presentación para la sustentación', 'PPT: problema, solución, diseño y resultados'],
    ], [3200, 5863], 'Productos del Entregable 4')
    out += tabla_simple([
        ['#', 'Elemento solicitado', 'Dónde se cumple'],
        ['1', 'Documento completo integrado (1-8)', 'Entregable final'],
        ['2', 'Diagrama de clases de diseño', '3.4'],
        ['3', 'Diagramas de secuencia', '3.5 (CU-01, CU-02 y CU-03)'],
        ['4', 'Patrones de diseño aplicados', '3.8'],
        ['5', 'Aplicación de GRASP', '3.6'],
        ['6', 'Evaluación ISO/IEC 25010', '6.2'],
        ['7', 'Coherencia entre perspectivas', '6.1'],
        ['8', 'Conclusiones y trabajo futuro', 'Capítulo VII'],
        ['9', 'Código fuente funcional (todas las capas)', 'Carpetas backend y frontend del repositorio; prueba de concepto CU-01 en 6.3'],
        ['10', 'README', 'README.md en la raíz del repositorio'],
        ['11', 'Documentación del código', 'Comentarios en servicios, repositorios, componentes y lib/'],
        ['12', 'Pruebas básicas', 'backend/test y frontend/test; 6.3 y 6.4'],
        ['13', 'Presentación', 'Sustentación (PPT)'],
        ['14', 'Defensa oral', 'Semana 16, sesión 32'],
    ], [500, 3700, 4863], 'Correspondencia entre los elementos solicitados y el contenido')
    return out


# ------------------------------------------------------------------------------------------------
# 4. Estilos, encabezados y empaquetado
# ------------------------------------------------------------------------------------------------
def estilos(src):
    st = etree.parse(os.path.join(src, 'word/styles.xml'))
    root = st.getroot()
    TNR = {'w:ascii': 'Times New Roman', 'w:hAnsi': 'Times New Roman', 'w:eastAsia': 'Times New Roman',
           'w:cs': 'Times New Roman'}
    dd = root.find('w:docDefaults', NS)
    rd = dd.find('w:rPrDefault/w:rPr', NS)
    for c in list(rd):
        rd.remove(c)
    rd.append(E('w:rFonts', TNR)); rd.append(E('w:sz', {'w:val': 24})); rd.append(E('w:szCs', {'w:val': 24}))
    rd.append(E('w:lang', {'w:val': 'es-PE', 'w:eastAsia': 'es-PE', 'w:bidi': 'ar-SA'}))
    pd = dd.find('w:pPrDefault/w:pPr', NS)
    if pd is not None:
        for c in list(pd):
            pd.remove(c)
        pd.append(E('w:spacing', {'w:before': 0, 'w:after': 0, 'w:line': 360, 'w:lineRule': 'auto'}))

    def estilo_p(sid, nombre, ppr, rpr, basado='Normal', siguiente=None, nivel=None, tab=None):
        viejo = root.find('w:style[@w:styleId="%s"]' % sid, NS)
        if viejo is not None:
            root.remove(viejo)
        s = E('w:style', {'w:type': 'paragraph', 'w:styleId': sid})
        s.append(E('w:name', {'w:val': nombre}))
        if basado:
            s.append(E('w:basedOn', {'w:val': basado}))
        if siguiente:
            s.append(E('w:next', {'w:val': siguiente}))
        s.append(E('w:qFormat'))
        p = E('w:pPr')
        for k, v in ppr:
            p.append(E(k, v))
        if tab:
            p.append(E('w:tabs', None, E('w:tab', {'w:val': 'right', 'w:leader': tab, 'w:pos': 9063})))
        if nivel is not None:
            p.append(E('w:outlineLvl', {'w:val': nivel}))
        ordenar(p, ORDEN_PPR)
        s.append(p)
        r = E('w:rPr', None, E('w:rFonts', TNR))
        for k, v in rpr:
            r.append(E(k, v))
        s.append(r)
        root.append(s)

    def esp(antes=0, despues=0, linea=360):
        return ('w:spacing', {'w:before': antes, 'w:after': despues, 'w:line': linea, 'w:lineRule': 'auto'})
    T = lambda n: [('w:sz', {'w:val': n * 2}), ('w:szCs', {'w:val': n * 2})]
    N = [('w:b', {}), ('w:bCs', {})]
    J = lambda v: ('w:jc', {'w:val': v})

    estilo_p('Normal', 'Normal', [esp()], T(12), basado=None)
    for sid, nombre in [('BodyText', 'Body Text'), ('FirstParagraph', 'First Paragraph')]:
        estilo_p(sid, nombre, [esp(), ('w:ind', {'w:firstLine': 720}), J('both')], T(12))
    estilo_p('Lista', 'Lista', [esp(), J('both')], T(12))
    estilo_p('Compact', 'Compact', [esp()], T(12))
    estilo_p('TablaTexto', 'Texto de tabla', [esp(linea=240), J('left')], T(10))
    estilo_p('TituloTabla', 'Título de tabla', [esp(240, 60, 240), ('w:keepNext', {}),
             ('w:ind', {'w:left': 1077, 'w:hanging': 1077}), J('both')], T(12), siguiente='TablaTexto')
    estilo_p('TituloFigura', 'Título de figura', [esp(60, 240, 240), ('w:ind', {'w:left': 1191, 'w:hanging': 1191}),
             J('both')], T(12))
    estilo_p('FiguraImagen', 'Figura', [esp(240, 0, 240), ('w:keepNext', {}), J('center')], T(12))
    estilo_p('Heading1', 'heading 1', [esp(0, 240), ('w:keepNext', {}), J('center')], N + T(12),
             siguiente='FirstParagraph', nivel=0)
    estilo_p('Heading2', 'heading 2', [esp(240, 120), ('w:keepNext', {}), J('left')], N + T(12),
             siguiente='FirstParagraph', nivel=1)
    estilo_p('Heading3', 'heading 3', [esp(240, 120), ('w:keepNext', {}), J('left')], N + T(12),
             siguiente='FirstParagraph', nivel=2)
    estilo_p('Heading4', 'heading 4', [esp(120, 60), ('w:keepNext', {}), J('left')],
             N + [('w:i', {}), ('w:iCs', {})] + T(12), siguiente='FirstParagraph', nivel=3)
    estilo_p('Bibliography', 'Bibliography', [esp(0, 120), ('w:ind', {'w:left': 720, 'w:hanging': 720}), J('left')], T(12))
    estilo_p('SourceCode', 'Source Code', [esp(120, 120, 240)],
             [('w:rFonts', {'w:ascii': 'Courier New', 'w:hAnsi': 'Courier New', 'w:cs': 'Courier New'})] + T(9))
    estilo_p('Portada', 'Portada', [J('center')], T(12))
    estilo_p('TituloIndice', 'Título de índice', [esp(0, 360), J('center')], N + T(12))
    estilo_p('IndiceCabecera', 'Cabecera de índice', [esp(0, 120)], T(12), tab='none')
    estilo_p('IndiceCuerpo', 'Cuerpo de índice', [esp()], T(12))
    for i, sangria in [(1, 0), (2, 567), (3, 1134)]:
        estilo_p('TOC%d' % i, 'toc %d' % i, [esp(60 if i == 1 else 0, 0), ('w:ind', {'w:left': sangria})],
                 (N if i == 1 else []) + T(12), siguiente='Normal', tab='dot')
    estilo_p('TableofFigures', 'table of figures', [esp(), ('w:ind', {'w:left': 1077, 'w:hanging': 1077})], T(12),
             siguiente='Normal', tab='dot')
    estilo_p('Encabezado', 'header', [J('right')], T(12))
    verb = root.find('w:style[@w:styleId="VerbatimChar"]', NS)
    if verb is not None:
        rp = verb.find('w:rPr', NS)
        for c in list(rp):
            rp.remove(c)
        rp.append(E('w:rFonts', {'w:ascii': 'Courier New', 'w:hAnsi': 'Courier New', 'w:cs': 'Courier New'}))
        rp.append(E('w:sz', {'w:val': 20})); rp.append(E('w:szCs', {'w:val': 20}))
    for c in list(root.iter(q('w:color'))):  # sin colores heredados: texto en negro
        c.getparent().remove(c)
    ordenar_todos_ppr(root)
    return etree.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)


ENCABEZADO_NUMERO = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                     '<w:hdr xmlns:w="%s"><w:p><w:pPr><w:pStyle w:val="Encabezado"/><w:jc w:val="right"/></w:pPr>'
                     '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
                     '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>'
                     '</w:p></w:hdr>') % W
ENCABEZADO_VACIO = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                    '<w:hdr xmlns:w="%s"><w:p><w:pPr><w:pStyle w:val="Encabezado"/></w:pPr></w:p></w:hdr>') % W


def escribir(src, doc_tree, cuerpo, estilos_xml, logo_run, destino, titulo_doc):
    trabajo = tempfile.mkdtemp(prefix='unas_')
    try:
        shutil.rmtree(trabajo)
        shutil.copytree(src, trabajo)
        arbol = copy.deepcopy(doc_tree)
        raiz = arbol.getroot()
        raiz.replace(raiz.find('w:body', NS), cuerpo)
        for p in cuerpo.iter(q('w:p')):
            if p.get('data-logo'):
                del p.attrib['data-logo']
                if logo_run is not None:
                    p.append(copy.deepcopy(logo_run))
        ordenar_todos_ppr(raiz)
        arbol.write(os.path.join(trabajo, 'word/document.xml'), xml_declaration=True, encoding='UTF-8', standalone=True)
        open(os.path.join(trabajo, 'word/styles.xml'), 'wb').write(estilos_xml)
        # encabezados: número de página arriba a la derecha y encabezado vacío para la primera página
        for viejo in os.listdir(os.path.join(trabajo, 'word')):
            if re.match(r'(header|footer)\d+\.xml$', viejo):
                os.remove(os.path.join(trabajo, 'word', viejo))
        open(os.path.join(trabajo, 'word/header1.xml'), 'w', encoding='utf-8').write(ENCABEZADO_NUMERO)
        open(os.path.join(trabajo, 'word/header2.xml'), 'w', encoding='utf-8').write(ENCABEZADO_VACIO)
        rels_p = os.path.join(trabajo, 'word/_rels/document.xml.rels')
        rels = open(rels_p, encoding='utf-8').read()
        rels = re.sub(r'<Relationship [^>]*Target="(header|footer)\d+\.xml"[^>]*/>', '', rels)
        rels = rels.replace('</Relationships>',
                            '<Relationship Id="rIdHdrNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
                            '<Relationship Id="rIdHdrVacio" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/>'
                            '</Relationships>')
        # imágenes que este documento no usa
        usadas = set(re.findall(r'r:embed="([^"]+)"', open(os.path.join(trabajo, 'word/document.xml'), encoding='utf-8').read()))
        for m in list(re.finditer(r'<Relationship [^>]*/>', rels)):
            rel = m.group(0)
            if '/image"' in rel and re.search(r'Id="([^"]+)"', rel).group(1) not in usadas:
                archivo = os.path.join(trabajo, 'word', re.search(r'Target="([^"]+)"', rel).group(1))
                if os.path.exists(archivo):
                    os.remove(archivo)
                rels = rels.replace(rel, '')
        open(rels_p, 'w', encoding='utf-8').write(rels)
        ct_p = os.path.join(trabajo, '[Content_Types].xml')
        ct = open(ct_p, encoding='utf-8').read()
        ct = re.sub(r'<Override PartName="/word/(header|footer)\d+\.xml"[^>]*/>', '', ct)
        ct = ct.replace('</Types>',
                        '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
                        '<Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>')
        for ext, mime in (('png', 'image/png'), ('jpeg', 'image/jpeg'), ('jpg', 'image/jpeg'), ('svg', 'image/svg+xml')):
            if 'Extension="%s"' % ext not in ct:
                ct = ct.replace('<Default Extension="xml"', '<Default Extension="%s" ContentType="%s" /><Default Extension="xml"' % (ext, mime), 1)
        open(ct_p, 'w', encoding='utf-8').write(ct)
        # Word actualiza los índices al abrir el documento
        st_p = os.path.join(trabajo, 'word/settings.xml')
        ajustes = etree.parse(st_p)
        sr = ajustes.getroot()
        if sr.find('w:updateFields', NS) is None:
            sr.append(E('w:updateFields', {'w:val': 'true'}))
        for tfl in sr.findall('w:themeFontLang', NS):
            tfl.set(q('w:val'), 'es-PE')
        hijos = list(sr)
        for h in hijos:
            sr.remove(h)
        hijos.sort(key=lambda h: ORDEN_SETTINGS.index(h.tag.split('}')[1]) if h.tag.split('}')[1] in ORDEN_SETTINGS else 999)
        for h in hijos:
            sr.append(h)
        ajustes.write(st_p, xml_declaration=True, encoding='UTF-8', standalone=True)
        # pandoc puede escribir identificadores de lista (nsid) más cortos que los 8 dígitos del esquema
        nu_p = os.path.join(trabajo, 'word/numbering.xml')
        if os.path.exists(nu_p):
            nu = open(nu_p, encoding='utf-8').read()
            nu = re.sub(r'(<w:nsid w:val=")([0-9A-Fa-f]{1,7})(")', lambda m: m.group(1) + m.group(2).zfill(8) + m.group(3), nu)
            open(nu_p, 'w', encoding='utf-8').write(nu)
        core = os.path.join(trabajo, 'docProps/core.xml')
        if os.path.exists(core):
            c = open(core, encoding='utf-8').read()
            c = re.sub(r'<dc:title>.*?</dc:title>', '<dc:title>%s</dc:title>' % titulo_doc, c)
            open(core, 'w', encoding='utf-8').write(c)
        temporal = destino + '.tmp'
        with zipfile.ZipFile(temporal, 'w', zipfile.ZIP_DEFLATED) as z:
            for d, _, archivos in os.walk(trabajo):
                for f in archivos:
                    completo = os.path.join(d, f)
                    z.write(completo, os.path.relpath(completo, trabajo))
        os.replace(temporal, destino)
    finally:
        shutil.rmtree(trabajo, ignore_errors=True)


def logo_de(doc_tree):
    """Toma el logotipo que pandoc puso en la carátula y lo ajusta a 3 cm de ancho (máx. 4 cm de alto)."""
    for p in doc_tree.iter(q('w:p')):
        if estilo(p) == 'Logo' and p.find('w:r', NS) is not None:
            r = copy.deepcopy(p.find('w:r', NS))
            ext = r.find('.//wp:extent', NS)
            if ext is None:
                return None
            cx, cy = int(ext.get('cx')), int(ext.get('cy'))
            ncx = int(3.0 * 360000); ncy = int(cy * ncx / cx)
            if ncy > 4 * 360000:
                ncy = 4 * 360000; ncx = int(cx * ncy / cy)
            for e in r.iter():
                if (e.tag.endswith('}extent') or e.tag.endswith('}ext')) and e.get('cx'):
                    e.set('cx', str(ncx)); e.set('cy', str(ncy))
            return r
    return None


def main():
    if len(sys.argv) != 2:
        sys.exit('Uso: python tools/formato_unas.py ENTREGABLE_FINAL.docx')
    entrada = os.path.abspath(sys.argv[1])
    c = json.load(open(os.path.join(HERE, 'caratula.json'), encoding='utf-8'))
    titulos = json.load(open(os.path.join(HERE, 'titulos_tablas.json'), encoding='utf-8'))

    src = tempfile.mkdtemp(prefix='unas_src_')
    try:
        with zipfile.ZipFile(entrada) as z:
            z.extractall(src)
        doc_tree = etree.parse(os.path.join(src, 'word/document.xml'))
        if not any(estilo(p) == 'Heading1' for p in doc_tree.iter(q('w:p'))):
            sys.exit('El documento no tiene capítulos (Heading 1): ¿es la salida de pandoc de build.mjs?')
        logo = logo_de(doc_tree)
        cuerpo = preparar_cuerpo(doc_tree, titulos)
        xml_estilos = estilos(src)
        salidas = [
            (entrada, todo, 'DOCUMENTO DE DISEÑO DETALLADO DE SOFTWARE',
             'Trabajo final del curso (Entregables 1 a 4)', None, 'Cuy-System – Entregable final'),
            (os.path.join(ROOT, 'entrega_03', 'ENTREGABLE3_CuySystem.docx'), capitulos({'V', 'VIII'}),
             'DISEÑO DE LA INTERFAZ GRÁFICA DE USUARIO', 'Entregable 3 – Unidad III: Diseño de interfaz de usuario',
             presentacion_e3, 'Cuy-System – Entregable 3'),
            (os.path.join(ROOT, 'entrega_04', 'ENTREGABLE4_CuySystem.docx'), capitulos({'VI', 'VII', 'VIII'}, {'III': 4}),
             'DISEÑO DE APLICACIÓN: INTEGRACIÓN Y CALIDAD',
             'Entregable 4 – Unidad IV: Diseño de aplicación, integración y calidad', presentacion_e4,
             'Cuy-System – Entregable 4'),
        ]
        for destino, seleccion, subtitulo, linea, presentacion, titulo_doc in salidas:
            b, nt, nf = ensamblar(cuerpo, seleccion, c, subtitulo, linea, presentacion)
            escribir(src, doc_tree, b, xml_estilos, logo, destino, titulo_doc)
            print('Formato UNAS: %s (%d tablas, %d figuras)' % (os.path.relpath(destino, ROOT), nt, nf))
    finally:
        shutil.rmtree(src, ignore_errors=True)


if __name__ == '__main__':
    main()
