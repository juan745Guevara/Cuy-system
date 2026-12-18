/**
 * Señala en el formulario el campo que rechazó el backend (WCAG 3.3.1).
 *
 * El backend responde `{ error, campo }` (por ejemplo, `campo: 'fecha'`). Esta función busca
 * en el formulario el control con `name` igual a `campo`, lo marca con `aria-invalid` (el lector
 * de pantalla lo anuncia y `globals.css` lo pinta en rojo) y le lleva el foco.
 * Sin `campo`, o si el formulario no tiene ese control, solo quita las marcas anteriores.
 */

type ErrorDeApi = { response?: { data?: { campo?: unknown } } };

/** El campo que indica el backend en un error de la API, si lo hay. */
export function campoDelError(err: unknown): string | null {
  const campo = (err as ErrorDeApi)?.response?.data?.campo;
  return typeof campo === 'string' && campo ? campo : null;
}

/** Quita las marcas de error de los campos del formulario. */
export function limpiarCampos(form: HTMLFormElement | null | undefined): void {
  form?.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
}

/** Marca y enfoca el campo que causó el error. Devuelve true si lo encontró. */
export function marcarCampo(form: HTMLFormElement | null | undefined, campo: string | null): boolean {
  limpiarCampos(form);
  if (!form || !campo) return false;
  const control = [...form.querySelectorAll<HTMLElement>('[name]')].find((el) => el.getAttribute('name') === campo);
  if (!control) return false;
  control.setAttribute('aria-invalid', 'true');
  control.focus();
  return true;
}
