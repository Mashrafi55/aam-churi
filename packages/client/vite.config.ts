import { defineConfig } from "vite";
// two pages: the game, and the page where you record voices for it
export default defineConfig({ server: { port: 5174 }, build: { target: "es2022", rollupOptions: { input: { main: "index.html", record: "record.html" } } } });
