'use client';

import NextLink from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, type ReactNode, type ComponentProps } from 'react';

type NavigateOptions = {
  replace?: boolean;
  state?: { from?: string };
};

type LinkProps = Omit<ComponentProps<typeof NextLink>, 'href'> & {
  to?: string;
  href?: string;
  children?: ReactNode;
};

/** Drop-in replacements for react-router-dom (Next.js App Router). */
export function Link({ to, href, children, ...props }: LinkProps) {
  return (
    <NextLink href={href ?? to ?? '/'} {...props}>
      {children}
    </NextLink>
  );
}

export function useNavigate() {
  const router = useRouter();
  return (to: string, options?: NavigateOptions) => {
    // El origen vale solo para la página a la que se va; si no, todas dirían «Volver a…» lo mismo.
    if (options?.state?.from) {
      sessionStorage.setItem('navFrom', JSON.stringify({ to: to.split('?')[0], from: options.state.from }));
    } else {
      sessionStorage.removeItem('navFrom');
    }
    if (options?.replace) router.replace(to);
    else router.push(to);
  };
}

export function useLocation() {
  const pathname = usePathname() || '/';
  let state: { from?: string } | null = null;
  if (typeof window !== 'undefined') {
    try {
      const guardado = JSON.parse(sessionStorage.getItem('navFrom') || 'null');
      if (guardado?.to === pathname && guardado.from) state = { from: guardado.from };
    } catch {
      sessionStorage.removeItem('navFrom');
    }
  }
  return { pathname, state };
}

export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (replace) router.replace(to);
    else router.push(to);
  }, [router, to, replace]);
  return null;
}

export function Outlet({ children }: { children?: ReactNode }) {
  return children;
}
