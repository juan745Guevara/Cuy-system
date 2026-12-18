import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { AuthUser } from '../auth/auth-user.types';
import { PrismaService } from '../prisma/prisma.service';

/** Exige un token válido y que la cuenta siga activa y con el rol con el que inició sesión. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException({ error: 'Inicie sesión para continuar' });

    let payload: AuthUser;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET!) as AuthUser;
    } catch {
      throw new UnauthorizedException({ error: 'Su sesión expiró. Inicie sesión de nuevo' });
    }

    const cuenta = await this.prisma.usuario.findUnique({
      where: { id: payload.id },
      select: { id: true, nombre: true, email: true, rol: true, activo: true },
    });
    if (!cuenta || cuenta.activo === false || cuenta.rol !== payload.rol) {
      throw new UnauthorizedException({ error: 'Su cuenta cambió. Inicie sesión de nuevo' });
    }
    req.user = { id: cuenta.id, nombre: cuenta.nombre, email: cuenta.email, rol: cuenta.rol };
    return true;
  }
}
