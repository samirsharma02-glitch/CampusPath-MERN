import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const apiPort = process.env.CAMPUSPATH_API_PORT || env.PORT || '3000';

    return {
        root: 'client',

        server: {
            host: '0.0.0.0',
            port: 5173,
            strictPort: true,
            proxy: {
                '/api': `http://127.0.0.1:${apiPort}`
            }
        },

        build: {
            outDir: '../dist',
            emptyOutDir: true
        }
    };
});