import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import { transporter } from "./nodemailer.js";
import { auth } from "./firebase.js";
import { generateCode, verifyCode } from "./codes.js";

dotenv.config();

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
        <p>Estamos enviando o código solicitado para a redefinição de senha da sua conta.</p>
        <p>Seu código é:</p>
        <h1 style="color:#2c7be5">${code}</h1>
        <p>Esse código expira em 10 minutos.</p>
        <p>Caso não tenha sido você a fazer essa ação, recomendamos investigar a segurança da sua conta.</p>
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
  if (!email || !code || !newPassword) {
    return res.status(400).json({ error: "Dados incompletos" });
  }

  try {
    console.log("[reset-password]", { email, code });

    const isValid = verifyCode(email, code);
    if (!isValid) {
      return res.status(400).json({ error: "Código inválido ou expirado" });
    }

    const user = await auth.getUserByEmail(email).catch(() => null);
    if (!user) return res.status(404).json({ error: "Usuário não encontrado" });

    await auth.updateUser(user.uid, { password: newPassword });

    res.json({ message: "Senha redefinida com sucesso!" });
  } catch (err) {
    console.error("Erro ao redefinir senha:", err);
    res.status(500).json({ error: "Erro ao redefinir senha" });
  }
});

// Envia mensagem de contato
app.post("/contact", async (req, res) => {
  const { email, assunto, mensagem } = req.body;

  if (!email || !assunto || !mensagem) {
    return res.status(400).json({ error: "Todos os campos são obrigatórios." });
  }

  try {
    await transporter.sendMail({
      from: `"Contato QHosp" <${process.env.GMAIL_USER}>`,
      to: process.env.GMAIL_USER,
      subject: `Novo contato: ${assunto}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
          <div style="background-color: #2c7be5; padding: 16px; text-align: center;">
            <h1 style="color: white; font-size: 20px; margin: 0;">Novo contato recebido</h1>
          </div>

          <div style="padding: 24px;">
            <p style="font-size: 16px; margin: 8px 0;"><strong>Email do usuário:</strong> ${email}</p>
            <p style="font-size: 16px; margin: 8px 0;"><strong>Assunto:</strong> ${assunto}</p>
            <p style="font-size: 16px; margin: 8px 0;"><strong>Mensagem:</strong></p>
            <div style="background-color: #f8f9fa; padding: 12px; border-radius: 6px; font-size: 15px;">
              ${mensagem}
            </div>
          </div>

          <div style="background-color: #f1f1f1; text-align: center; padding: 12px; font-size: 13px; color: #666;">
            © ${new Date().getFullYear()} QHosp - Gestão e Suporte Hospitalar
          </div>
        </div>
      `,
    });

    res.json({ message: "Mensagem enviada com sucesso!" });
  } catch (error) {
    console.error("Erro ao enviar mensagem de contato:", error);
    res.status(500).json({ error: "Erro ao enviar mensagem." });
  }
});

// Retorna dados da API de estabelecimentos (com paginação)
app.get("/api/estabelecimentos", (req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync("./cnes_estabelecimentos35.json", "utf-8"));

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
app.listen(process.env.PORT, () => {
  console.log(`Servidor rodando em http://localhost:${process.env.PORT}`);
});
