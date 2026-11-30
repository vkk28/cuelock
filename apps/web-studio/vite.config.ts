import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "firebase-firestore", test: /node_modules\/.*@firebase\/firestore/ },
            { name: "firebase-core", test: /node_modules\/.*(@firebase|firebase)\// },
            { name: "react-vendor", test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: "ui-vendor", test: /node_modules\/(lucide-react|zod)\// },
          ],
        },
      },
    },
  },
});
