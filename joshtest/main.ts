import { createApp } from 'vue'
import { createPinia } from 'pinia'
import vuetify from '../src/plugins/vuetify'
import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/red-hat-mono'
import './style.css'
import App from './App.vue'
import { testFamily, emailAction, branch } from './mode'
import Preview from './Preview.vue'
import AccountLink from './AccountLink.vue'
import JoinFamily from './JoinFamily.vue'
import { installTestFamily } from './demo/api'
import './keyboard'

if (testFamily) installTestFamily()

const page = emailAction === 'account' ? JoinFamily : emailAction ? AccountLink : App
// An invite opened in a tab that already shows Gene only changes the part after the #.
addEventListener('hashchange', () => { if (location.hash.startsWith('#account=')) location.reload() })
createApp(branch ? Preview : page, branch ? { page } : undefined).use(createPinia()).use(vuetify).mount('#app')
