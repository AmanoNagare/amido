import { createServer } from 'vite';

export default async function globalSetup() {
  const server = await createServer({
    server: {
      port: 1429,
      strictPort: true,
    },
  });
  await server.listen();

  return async () => {
    await server.close();
  };
}
