import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => ({
  // Only needed for the GitHub Pages build, which is served from a subpath
  // (username.github.io/repo-name/) rather than the domain root.
  base: command === 'build' ? '/ctt-home-practice-V1/' : '/',
  // `npm run dev:phone` serves https on the local network, because phones only
  // allow the microphone on a secure connection.
  plugins: [react(), ...(mode === 'phone' ? [basicSsl()] : [])],
}))
