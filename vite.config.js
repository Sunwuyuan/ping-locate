import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vuetify from "vite-plugin-vuetify";
import { shareMetadata } from "./scripts/share-metadata.mjs";
export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true }), shareMetadata],
});
