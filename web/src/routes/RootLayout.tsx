import { Outlet, ScrollRestoration } from 'react-router-dom';

/** Abre cada tela no topo e recupera a rolagem ao voltar no histórico. */
export default function RootLayout() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}
