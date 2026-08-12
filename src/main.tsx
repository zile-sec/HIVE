import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./styles/reduced-motion.css";

createRoot(document.getElementById("root")!).render(<App />);
