import { createApp } from "vue";
import { createVuetify } from "vuetify";
import { aliases, mdi } from "vuetify/iconsets/mdi-svg";
import "vuetify/styles";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
import App from "./App.vue";
const ui = createVuetify({
  icons: { defaultSet: "mdi", aliases, sets: { mdi } },
  theme: {
    defaultTheme: "light",
    themes: {
      light: {
        colors: {
          background: "#fafaf8",
          surface: "#ffffff",
          primary: "#f35b22",
          "on-background": "#141415",
          "on-primary": "#ffffff",
        },
      },
    },
  },
  defaults: { VBtn: { variant: "text" } },
});
createApp(App).use(ui).mount("#app");
