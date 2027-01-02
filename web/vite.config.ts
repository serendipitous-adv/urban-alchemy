import { defineConfig } from "vite";

export default defineConfig({
  base: "/urban-alchemy/",
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        glasshouseDemo: "glasshouse-demo.html",
      },
    },
  },
});
