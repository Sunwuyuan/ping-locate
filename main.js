import { createApp } from "vue";
import { createVuetify } from "vuetify";
import { aliases, mdi } from "vuetify/iconsets/mdi-svg";
import "vuetify/styles";
import App from "./App.vue";
const ui = createVuetify({
  icons: { defaultSet: "mdi", aliases, sets: { mdi } },
  theme: {
    defaultTheme: "dark",
    themes: {
      dark: {
        colors: {
          background: "#090f14",
          surface: "#151e26",
          primary: "#ffb46c",
        },
      },
    },
  },
  defaults: { VBtn: { variant: "text", rounded: "sm" } },
});
createApp(App).use(ui).mount("#app");
