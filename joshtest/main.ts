import { createApp } from 'vue'
import { createPinia } from 'pinia'
import vuetify from '../src/plugins/vuetify'
import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import '@fontsource-variable/dm-sans'
import './style.css'
import App from './App.vue'
import { testFamily, emailAction } from './mode'
import AccountLink from './AccountLink.vue'
import { installTestFamily } from './demo/api'

if (testFamily) installTestFamily()

createApp(emailAction ? AccountLink : App).use(createPinia()).use(vuetify).mount('#app')
