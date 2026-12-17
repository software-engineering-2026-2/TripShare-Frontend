import { createBrowserRouter } from 'react-router-dom';
import { authRoutes } from './auth';
import { mainRoutes } from './main';
import { privateRoutes } from './private';
import RootLayout from './RootLayout';

export const appRoutes = [...authRoutes, ...privateRoutes, ...mainRoutes];
export const router = createBrowserRouter([
  { element: <RootLayout />, children: appRoutes },
]);
