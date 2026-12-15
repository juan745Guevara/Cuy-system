import { PrismaClient } from '@prisma/client';

type QueryClient = Pick<PrismaClient, '$queryRawUnsafe'>;

function isControlStatement(sql: string): boolean {
  const cmd = sql.trim().toUpperCase();
  return cmd === 'BEGIN' || cmd === 'COMMIT' || cmd.startsWith('ROLLBACK');
}

/** Raw SQL row shape from $queryRawUnsafe (legacy repositories use dynamic columns). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SqlRow = any;

function toRows(result: unknown): { rows: SqlRow[] } {
  return { rows: Array.isArray(result) ? result : [] };
}

/**
 * Prisma informa los errores de SQL crudo como P2010 y deja el código de PostgreSQL en
 * `meta.code`. Como este puente se comporta como un cliente `pg`, el error expone ese código
 * en `code` (por ejemplo, 23505 para una clave duplicada), igual que lo haría `pg`.
 */
export function comoErrorPg(err: any) {
  if (err?.code === 'P2010' && typeof err.meta?.code === 'string') {
    err.prismaCode = err.code;
    err.code = err.meta.code;
  }
  return err;
}

async function ejecutar(client: QueryClient, sql: string, params: unknown[]) {
  try {
    return toRows(await client.$queryRawUnsafe(sql, ...params));
  } catch (err) {
    throw comoErrorPg(err);
  }
}

function createQueryFn(client: QueryClient) {
  return async (sql: string, params: unknown[] = []) => {
    if (isControlStatement(sql)) return { rows: [] };
    return ejecutar(client, sql, params);
  };
}

export type SqlBridge = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: SqlRow[] }>;
  connect: () => Promise<{
    query: (sql: string, params?: unknown[]) => Promise<{ rows: SqlRow[] }>;
    release: () => void;
  }>;
};

/** pg-compatible adapter backed by Prisma. */
export function createSqlBridge(prisma: PrismaClient): SqlBridge {
  return {
    query: createQueryFn(prisma),

    /**
     * Abre una transacción de Prisma con la interfaz de un cliente `pg`.
     * COMMIT y ROLLBACK esperan a que la base termine: al volver, el cambio ya es visible,
     * y si la confirmación falla, COMMIT lanza el error en lugar de perderlo.
     */
    connect() {
      return new Promise((resolve, reject) => {
        let opened = false;
        let finish: (end: 'COMMIT' | 'ROLLBACK') => void;
        const end = new Promise<'COMMIT' | 'ROLLBACK'>((r) => {
          finish = r;
        });

        const done = prisma.$transaction(async (tx) => {
          opened = true;
          resolve({
            query: async (sql: string, params: unknown[] = []) => {
              const cmd = sql.trim().toUpperCase();
              if (cmd === 'BEGIN') return { rows: [] };
              if (cmd === 'COMMIT') {
                finish('COMMIT');
                await done;
                return { rows: [] };
              }
              if (cmd.startsWith('ROLLBACK')) {
                finish('ROLLBACK');
                // No se lanza nada: quien pidió el ROLLBACK vuelve a lanzar su error original.
                await done.catch(() => undefined);
                return { rows: [] };
              }
              return ejecutar(tx, sql, params);
            },
            release() {
              finish('COMMIT');
            },
          });

          if ((await end) === 'ROLLBACK') throw new Error('ROLLBACK');
        });

        // Si ni siquiera se pudo abrir, falla connect(); después, el error llega por COMMIT.
        done.catch((err: Error) => {
          if (!opened) reject(err);
        });
      });
    },
  };
}
