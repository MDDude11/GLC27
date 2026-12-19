import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const githubPages = process.env.GITHUB_ACTIONS === "true";

export default defineConfig({
  base: githubPages ? "/GLC27/" : "/",
  plugins: [react()],
  server: {
    proxy: {
      "/api/send-registration-email": {
        target: "http://127.0.0.1:5001",
        changeOrigin: true,
        rewrite: () => "/glc2k27/asia-southeast1/sendRegistrationEmail"
      }
    }
  },
  preview: {
    proxy: {
      "/api/send-registration-email": {
        target: "http://127.0.0.1:5001",
        changeOrigin: true,
        rewrite: () => "/glc2k27/asia-southeast1/sendRegistrationEmail"
      }
    }
  },
  build: {
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, "index.html"),
        programme: resolve(import.meta.dirname, "programme.html"),
        glc27: resolve(import.meta.dirname, "glc27.html"),
        questionnaire: resolve(import.meta.dirname, "questionnaire.html"),
        matches: resolve(import.meta.dirname, "matches.html"),
        match: resolve(import.meta.dirname, "match.html"),
        scorer: resolve(import.meta.dirname, "scorer.html"),
        settings: resolve(import.meta.dirname, "settings.html"),
        about: resolve(import.meta.dirname, "about.html"),
        app: resolve(import.meta.dirname, "app.html"),
        "404": resolve(import.meta.dirname, "404.html")
      }
    }
  }
});
