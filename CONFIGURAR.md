# Configuração do FinançasCasal (passo a passo)

Tudo abaixo usa apenas planos **gratuitos** (Firebase Spark + GitHub Actions).

## 1. Ativar o login com Google (obrigatório)
1. Abra o [Firebase Console](https://console.firebase.google.com) → projeto **finan-981b3**.
2. **Authentication → Começar → Método de login → Google → Ativar**. Escolha um e-mail de suporte e salve.
3. **Authentication → Configurações → Domínios autorizados**: confirme que o domínio onde o app está publicado aparece
   (ex.: `seuusuario.github.io`). `localhost` já vem liberado.

## 2. Migrar seus dados antigos (faça ANTES do passo 3)
1. Publique a nova versão do site.
2. Entre com o seu Google, crie a conta do casal (seu nome e o da sua parceira).
3. Vá em **Configurações → Administração → Migrar dados da versão antiga**.
   Isso copia lançamentos, metas e patrimônio da versão sem login para a sua conta.
4. Confira os dados. Opcional: **Exportar backup** para guardar uma cópia.

## 3. Publicar as regras de segurança (obrigatório para vender)
1. Firebase Console → **Firestore Database → Regras**.
2. Apague o conteúdo e cole o arquivo `firestore.rules` deste projeto → **Publicar**.
3. A partir daqui, cada casal só enxerga os próprios dados e a versão antiga fica bloqueada.
4. Depois de conferir a migração, você pode apagar as coleções antigas `transactions`, `goals` e `patrimony`
   da raiz do Firestore (as novas ficam dentro de `households`).

## 4. Convidar a parceira
**Configurações → Parceiro(a) → Gerar convite** e envie o link. Ela entra com o Google dela e já cai na mesma conta.

## 5. Notificações no celular (opcional, grátis)
**a) Chave do navegador (VAPID)**
1. Firebase Console → ⚙ **Configurações do projeto → Cloud Messaging**.
2. Em **Certificados push da Web**, clique em **Gerar par de chaves** e copie a chave.
3. Cole em `js/config.js` na constante `FCM_VAPID_KEY` e publique o site.
4. No celular: abra o app → **Configurações → Ativar notificações**.
   No iPhone (iOS 16.4+), antes adicione o app à Tela de Início (Compartilhar → Adicionar à Tela de Início).

**b) Envio diário automático (GitHub Actions)**
1. Firebase Console → ⚙ **Configurações do projeto → Contas de serviço → Gerar nova chave privada** (baixa um JSON).
   ⚠️ Esse arquivo é secreto: nunca coloque no repositório.
2. No GitHub, no repositório do site: **Settings → Secrets and variables → Actions**
   - **New repository secret**: nome `FIREBASE_SERVICE_ACCOUNT`, valor = conteúdo inteiro do JSON.
   - Aba **Variables → New repository variable**: nome `APP_URL`, valor = endereço do app com `/` no final
     (ex.: `https://seuusuario.github.io/finan/`).
3. Pronto: todo dia às 08:00 o workflow `.github/workflows/lembretes.yml` envia os lembretes.
   Para testar na hora: aba **Actions → Lembretes diários → Run workflow**.

Mesmo sem o passo (b), quem ativou as notificações recebe um aviso ao abrir o app quando há contas vencendo hoje ou atrasadas.

## 6. Páginas legais
Edite `privacidade.html` e `termos.html` e troque `[NOME COMPLETO OU RAZÃO SOCIAL]`, `[CPF/CNPJ]` e `[E-MAIL DE CONTATO]`.

## Limites do plano gratuito (Firebase Spark)
50 mil leituras e 20 mil gravações por dia, 1 GB de armazenamento. O app usa cache offline para economizar leituras;
dá para atender algumas centenas de casais ativos antes de precisar do plano pago (que cobra só o excedente).
