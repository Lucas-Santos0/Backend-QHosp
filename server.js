import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { transporter } from "./nodemailer.js";
import { auth } from "./firebase.js";
import { generateCode, verifyCode } from "./codes.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Envia o código por e-mail
app.post("/forgot-password", async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "E-mail obrigatório" });

  try {
    const code = generateCode(email);

    await transporter.sendMail({
      from: "QHosp <qhospp@gmail.com>",
      to: email,
      subject: "Código de redefinição de senha - QHosp",
      html: `
        <h2>Olá!</h2>
        <p>Seu código é:</p>
        <h1 style="color:#2c7be5">${code}</h1>
        <p>Esse código expira em 10 minutos.</p>
      `,
    });

    const response = { message: "Código enviado com sucesso!" };
    if (process.env.NODE_ENV === "development") response.code = code;

    res.json(response);
  } catch (err) {
    console.error("Erro ao enviar e-mail:", err);
    res.status(500).json({ error: "Erro ao enviar e-mail" });
  }
});

// Redefine a senha
app.post("/reset-password", async (req, res) => {
  const { email, code, newPassword } = req.body;
  if (!email || !code || !newPassword)
    return res.status(400).json({ error: "Dados incompletos" });

  try {
    const isValid = verifyCode(email, code);
    if (!isValid)
      return res.status(400).json({ error: "Código inválido ou expirado" });

    const user = await auth.getUserByEmail(email).catch(() => null);
    if (!user) return res.status(404).json({ error: "Usuário não encontrado" });

    await auth.updateUser(user.uid, { password: newPassword });

    res.json({ message: "Senha redefinida com sucesso!" });
  } catch (err) {
    console.error("Erro ao redefinir senha:", err);
    res.status(500).json({ error: "Erro ao redefinir senha" });
  }
});

// Contato
app.post("/contact", async (req, res) => {
  const { email, assunto, mensagem } = req.body;

  if (!email || !assunto || !mensagem)
    return res.status(400).json({ error: "Todos os campos são obrigatórios." });

  try {
    await transporter.sendMail({
      from: `"Contato QHosp" <${process.env.GMAIL_USER}>`,
      to: process.env.GMAIL_USER,
      subject: `Novo contato: ${assunto}`,
      html: `
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Assunto:</strong> ${assunto}</p>
        <p><strong>Mensagem:</strong> ${mensagem}</p>
      `,
    });

    res.json({ message: "Mensagem enviada com sucesso!" });
  } catch (error) {
    console.error("Erro ao enviar mensagem de contato:", error);
    res.status(500).json({ error: "Erro ao enviar mensagem." });
  }
});

// Dados CNES
app.get("/api/estabelecimentos", (req, res) => {
  try {
    const filePath = path.join(__dirname, "cnes_estabelecimentos35.json");
    const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;

    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;

    const results = data.slice(startIndex, endIndex);

    res.json({
      total: data.length,
      page,
      totalPages: Math.ceil(data.length / limit),
      results,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao ler o arquivo JSON" });
  }
});

// Inicia servidor
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
