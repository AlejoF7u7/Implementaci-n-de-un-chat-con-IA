import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { InferenceClient } from "@huggingface/inference";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const HF_TOKEN = process.env.HF_TOKEN;
const HF_MODEL = process.env.HF_MODEL || "Qwen/Qwen2.5-7B-Instruct";
const HF_PROVIDER = process.env.HF_PROVIDER || "hf-inference";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const hf = new InferenceClient(HF_TOKEN);

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    message: "Backend funcionando",
    model: HF_MODEL,
    provider: HF_PROVIDER
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    if (!HF_TOKEN) {
      return res.status(500).json({
        error: "Falta HF_TOKEN en el archivo .env"
      });
    }

    const { messages, model } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Debes enviar un arreglo messages con al menos un mensaje."
      });
    }

    const safeMessages = messages
      .filter(m => m && typeof m.content === "string")
      .slice(-5);

    let prompt = "";
    for (const msg of safeMessages) {
      prompt += `${msg.role === "user" ? "Usuario" : "Asistente"}: ${msg.content}\n`;
    }
    prompt += "Asistente:";

    const response = await hf.textGeneration({
      model: model || HF_MODEL,
      inputs: prompt,
      parameters: {
        max_new_tokens: 200,
        temperature: 0.7,
        top_p: 0.9,
        repetition_penalty: 1.2
      }
    });

    const answer = response?.[0]?.generated_text?.replace(prompt, "").trim() || "No se recibió respuesta del modelo.";

    res.json({ answer });
  } catch (error) {
    console.error("Error en /api/chat:", error);

    const message = error?.message || "Error desconocido";
    const isPermissionError = /permission|permissions|Inference Providers|401|403/i.test(message);
    const friendlyError = isPermissionError
      ? "El token de Hugging Face no tiene permisos para usar el modelo. Verifica el token o cambia la configuración del proveedor."
      : "No se pudo generar la respuesta.";

    res.status(500).json({
      error: friendlyError,
      detail: message
    });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor listo en http://localhost:${PORT}`);
});