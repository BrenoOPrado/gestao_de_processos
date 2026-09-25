# Como abrir o Ascendra no celular (Android)

## Causa mais comum no seu PC

Seu computador tem **VPN (Radmin VPN)** ativa. Isso faz o Expo enviar um endereço errado para o celular, e a conexão falha mesmo na mesma Wi‑Fi.

**Solução rápida:** desative a VPN enquanto testa o app, **ou** use o modo **tunnel** (abaixo).

---

## Antes de tudo

1. **Expo Go SDK 56** instalado (não use o da Play Store)
   - https://expo.dev/go?sdkVersion=56&platform=android&device=true
2. Na pasta do projeto:
   ```powershell
   cd "C:\Users\breno\OneDrive\Documentos\Projetos\Projeto_Gestao\ascendra"
   npm install
   ```

---

## Método 1 — Tunnel (recomendado se não conecta)

Funciona com VPN, redes diferentes e firewall.

```powershell
npm run start:tunnel
```

1. Aguarde aparecer **Tunnel ready** e o **QR Code** (pode levar 1–2 min)
2. Abra o **Expo Go SDK 56** no celular
3. Escaneie o QR Code
4. Na tela de login, crie uma organização ou entre com uma conta já cadastrada.

---

## Método 2 — Wi‑Fi (mais rápido, sem VPN)

1. **Desative** Radmin VPN (ou qualquer VPN)
2. Celular e PC na **mesma Wi‑Fi**
3. Rode:

```powershell
npm run start:mobile
```

O script usa o IP correto (`192.168.x.x`) automaticamente.

---

## Método 3 — Cabo USB (mais confiável)

1. No celular: **Opções do desenvolvedor → Depuração USB** (ativar)
2. Conecte o cabo USB ao PC
3. Rode:

```powershell
npm run start:usb
```

4. No Expo Go, escaneie o QR ou digite: `exp://localhost:8081`

> Precisa do **Android Platform Tools** (ADB). Se der erro, use o Método 1 (tunnel).

---

## Firewall do Windows

Se aparecer aviso ao rodar `npm run start:tunnel` ou `start:mobile`:

- Marque **Redes privadas**
- Clique em **Permitir acesso**

---

## Na tela de login

Crie uma organização (`Criar organização`) ou entre com uma conta já cadastrada.

---

## Ainda não funciona?

Envie:
1. Qual comando usou (`start:tunnel`, `start:mobile` ou `start:usb`)
2. A mensagem exata no celular
3. Se a VPN está ligada ou desligada
