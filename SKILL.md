---
name: naama-skill-igreja
description: Cria vídeo chamada de conferência ou evento de igreja em motion 3D (Remotion + three.js) no estilo "Fome por Sua Glória" do Naamã, com câmera avançando, frases em camadas de profundidade, slides dos preletores, versões 16:9 e 9:16, preview no player e render no PC.
---

# Naamã Skill Igreja: chamada de conferência em motion 3D

Vídeo chamada de 45s a 1min15 para conferência, culto especial ou evento de igreja. A câmera **sempre avança** por um espaço 3D. Ela anda devagar enquanto o conteúdo respira na tela e **acelera forte** para atravessar cada frase, como se o espectador mergulhasse no texto. Cada frase tem duas camadas em profundidades diferentes. Os preletores entram como slides com a foto recortada, um glow atrás e o vídeo deles pregando ao fundo. A identidade visual segue o flyer do evento à risca.

Se a pasta `template/` existir ao lado deste arquivo, ela é o ponto de partida: é o projeto Remotion completo do vídeo original, sem as mídias do cliente. Se ela não existir, construa seguindo as receitas da seção 5.

---

## 1. Regras de conduta (inegociáveis)

- **Nunca decidir nada sozinho.** Cor, fonte, texto, ordem, take, música, duração: toda dúvida vira pergunta.
- **Nunca gerar MP4 antes da aprovação.** A aprovação é sempre pelo preview no Remotion Player, publicado como página.
- **O render final roda no PC do aluno**, porque com placa de vídeo leva minutos. Na nuvem, com WebGL por software, leva horas.
- **O que foi aprovado fica travado.** Ajuste só o que foi pedido, sem "melhorar" outras partes.
- Movimentos sempre com aceleração e desaceleração (bezier), nunca linear. Nada parado e duro na tela: o texto faz tracking lento e a câmera continua avançando. Se a duração de uma cena mudar depois que a curva já estiver calibrada, recalcule a velocidade na mesma proporção (`nova_vel = vel_antiga / razão`) — só trocar o fps não resolve, a curva perde a forma.
- Sem travessão (—) nos textos do vídeo.

---

## 2. Perguntas (uma rodada só, antes de qualquer código)

1. **Flyer ou identidade visual** do evento: imagem do flyer, cores, fontes (arquivo ou nome) e logo em PNG.
2. **Textos exatos**, na ordem:
   - frases de abertura no formato *linha pequena + linha grande* (ex.: "ROGO-TE QUE ME MOSTRES" / "A TUA GLÓRIA") e qual palavra é a heroína (ganha o degradê);
   - título do evento;
   - datas, horários e local;
   - frases do miolo;
   - "preletores" ou "convidados";
   - CTA final (inscrição, @, site).
3. **Preletores**: nome e sobrenome (o primeiro nome tem destaque), foto com fundo removido em PNG e um vídeo de cada um pregando ou cantando, para o fundo.
4. **Vídeos de fundo**: takes de louvor, mãos levantadas, público, palco, fachada e cidade.
5. **Música**: arquivo e BPM, se souber. Pergunte também onde pode cortar para caber na duração.
6. **Duração e formatos**: 16:9 (1920x1080), 9:16 Reels (1080x1920) ou os dois.
7. **Referência** de vídeo, se houver.
8. **Quem é quem**: quais pessoas são pregadores e quais são cantores, e se cada grupo entra junto numa cena ou uma pessoa por cena.
9. **Nome abaixo da foto**: confirmar a grafia de cada nome.
10. **Fundo**: usar os vídeos da pasta de background ou criar um fundo animado.
11. **Logo da igreja, cores e fonte**, se não vieram no flyer.

Se faltar material, liste o que falta e espere. Não invente texto, data nem nome.

---

## 3. Fluxo em etapas (aprovação em cada uma)

1. **Storyboard em texto.** Uma tabela com cena, frame de início, o que entra, como sai, take de fundo e som. Os cortes caem no compasso da música (`framesPerBeat = 30*60/BPM`). Espere a aprovação.
2. **Amostra.** Faça os primeiros 4 a 6 segundos: a frase 1 e a primeira passagem da câmera. Publique o player e espere a aprovação da estética.
3. **Vídeo completo** no player. Depois, ajuste em rodadas e republique o mesmo player a cada rodada.
4. **Versão 9:16**, se pedida, com a mesma edição e animação (seção 5.9).
5. **Render no PC do aluno** (seção 7). Só depois do "pode renderizar".

---

## 4. Estrutura do projeto (template)

```
template/
  package.json            remotion 4, @remotion/three, @react-three/fiber 9, three 0.170, @remotion/player, esbuild
  src/index.ts            registerRoot
  src/Root.tsx            Composition "Intro" 1920x1080 e "Reels" 1080x1920, 30fps, duração TL.END
  src/timeline.json       frames de cada passagem (P1, P2, P3, TITLE, B1..B4, COM, SP1..SP4, CTA, END)
  src/takes.ts            TAKES (vídeos de fundo por janela de frames) e SPEAKERS (preletores)
  src/theme.ts            cores do flyer, BPM, easings, asset()
  src/Intro.tsx           vídeos ocultos, ThreeCanvas, LensHits, música, whoosh em cada passagem
  src/layers.tsx          fontes, SVG defs, LensHit, Finish (grão e vinheta)
  src/scene/camera.ts     trajetória da câmera e tremor
  src/scene/Scene3D.tsx   cena inteira: névoa, luzes, textos, título, preletores, pós-processamento
  src/scene/Floaters.tsx  partículas flutuando e pontinhos presos às frases
  src/letters.json        posições de cada letra (gerado pelo textgen)
  src/player-entry.tsx    entrada do Remotion Player para a página de preview
  site/index.html         página do preview (player.js + assets/)
  textgen/                gerador dos atlas de letras (gen3.js + post3.py + words3.html + lines.json)
  public/                 texturas genéricas, fontes e whoosh; as mídias do cliente entram aqui
```

**Para um evento novo, edite nesta ordem:**

1. `theme.ts`: as cores do flyer.
2. `textgen/lines.json`: os textos.
3. Rode o textgen.
4. `timeline.json`: os frames, alinhados à música.
5. `takes.ts`: os vídeos e os preletores.
6. Os textos fixos do título dentro de `Scene3D.tsx` (TitleLockup).

---

## 5. Receitas técnicas (o coração do estilo)

### 5.1 Câmera sempre avançando
```ts
const A = 230, W = 6.5, CRUISE = 4;            // pico extra, largura do pulso (frames), velocidade lenta
const burst = f => PASSES.reduce((a,p) => a + A*Math.exp(-(((f-p)/W)**2)), 0);
const speed = f => CRUISE + burst(f);
// camZ: integração com 8 subpassos por frame (pré-calculada num array), câmera em -Z
const burstAmount = f => Math.min(1, burst(f)/A);   // dirige o motion blur e o tremor
```
- O tremor só existe durante a aceleração, com amplitude `burstAmount^1.6`. Com a câmera lenta é zero. Não incline a câmera nem gire o texto.
- `PASSES` são os frames em que a câmera atravessa cada frase. Cada passagem ganha um whoosh que começa 33 frames antes, a volume 0.3.

### 5.2 Camadas de profundidade com escala compensada
```ts
const D_REF = 1700;                        // distância em que 1 unidade = 1px (fov 40, 1080 de altura)
const lay = dz => (D_REF - dz) / D_REF;    // escala que compensa a profundidade
DZ_BIG = 300; DZ_SMALL = -2200;            // frase grande à frente, pequena 2.500 atrás
DZ_NAME = 300; DZ_PERSON = -2200;          // nome à frente, foto atrás
TDZ_BIG = 450; TDZ_SMALL = -800;           // título
BG_DZ = -4400;                             // vídeo do preletor bem ao fundo
```
- Cada camada é posicionada em `z + dz`, e seu x, y e escala são multiplicados por `lay(dz)`. Na tela, as duas camadas parecem do mesmo tamanho e na posição desenhada. Quando a câmera avança, a parallax revela a profundidade.
- **Saída em camadas:** o elemento grande fica para trás (`LAG_BIG = -220`, sai depois) e o pequeno vem antes (`LAG_SMALL = 160`, sai primeiro).
- A camada pequena de trás tem profundidade de campo (`dof 0.6`, levemente desfocada).
- As camadas distantes fazem fade na passagem. Sem isso, elas vazam para a cena seguinte.

### 5.3 Texto em atlas de letras
Cada letra é uma textura própria. Isso permite stagger por letra, desfoque nas bordas e tracking.
1. Em `textgen/lines.json`, cada linha leva `id`, `cls` (light, b168 ou b140: o peso e o tamanho em `words3.html`), `gap`, `words`, `hero` (os índices das palavras com degradê ciano até branco), `impact` e `defocus` (desfoque nas pontas com franja cromática).
2. `node gen3.js` usa o Playwright para tirar um print de cada letra e gerar o manifesto com as posições.
3. Dentro de `textgen/`, rode `python3 post3.py ../public/t/`. Ele aplica glow, degradê herói e defocus, gera as versões *soft* e *sharp* e empacota em atlas `atlas_<id>_s.png` e `atlas_<id>_b.png`.
4. O `post3.py` grava as posições em `src/letters.json`. Se o flyer tiver a palavra-herói desenhada (lettering), salve como `public/gloria_group.png` e o script gera as versões dela também.
- **Entradas:** fade cruzado entre a versão suave e a nítida, com subida leve. Stagger de 4 a 5 frames por letra e duração de 42 a 44 frames.
- **Respiração:** tracking lento enquanto a frase está na tela.

### 5.4 Fundo: luz fluida + névoa
- Antes da cena, um shader em tela cheia (`FLOW_FRAG`) desenha manchas de luz fluindo nas cores do flyer. Ele precisa ser visível: blobs fortes e velocidade cerca de 4x a de um fundo "parado".
- Névoa e nuvens (`FogField`, `FarFog`) espalhadas pelo caminho da câmera, mais fracas perto dos textos (`zoneFactor`).
- Partículas em todas as profundidades, mais pontinhos de luz presos a cada frase que saem junto com ela.
- Pós-processamento: motion blur radial proporcional a `burstAmount`. Por cima, grão, vinheta e LensHit nos impactos (título, preletores e CTA).

### 5.5 Vídeos de fundo (takes)
- Um take por vez, com uns 4 segundos e fusão curta. Os takes `bg` (louvor) ficam bem graduados nas cores do flyer. Os takes `broll` (cidade, fachada) aparecem mais.
- Os takes passam por gradient map com as cores do flyer, para tudo ficar na identidade.

### 5.6 Título (lockup)
Reproduza o lettering do flyer em camadas: a palavra-herói à frente (`TDZ_BIG`) e o restante atrás (`TDZ_SMALL`): nome do evento, ano, logo e datas. Os elementos entram com stagger e depois fazem tracking lento.

### 5.7 Slides dos preletores
- **Foto:** `PersonPlane` com shader que grada a foto na luz ambiente (as cores do fundo), para ela não parecer colada.
- **Glow:** atrás da pessoa, no centro visual dela. Ele faz fade in já parado na posição final, sem deslizar. Num slide com duas pessoas, o glow fica atrás das duas.
- **Entrada:** a foto vem da direita com aceleração e desaceleração. Depois segue deslizando devagar (0,5 px por frame).
- **Fundo:** o vídeo do preletor pregando ou cantando, graduado e desfocado, em `BG_DZ`. Use `crop` para centralizar a pessoa no vídeo e cortar legendas queimadas, @ de Instagram ou texto de tela. O vídeo do preletor anterior faz fade na passagem.
- **Nome:** o primeiro nome em destaque (peso maior), o sobrenome menor e espaçado.

### 5.8 Música e edição
- O corte da música fica alinhado ao compasso, para caber na duração.
- Todas as passagens caem em batidas. O impacto maior vai no título.
- Os textos ficam pelo menos 1,5 segundo legíveis antes da passagem.

### 5.8.1 Efeitos sonoros (somente destas 3 fontes)
- Openverse: https://openverse.org
- Real SFX: https://github.com/Clipwing/skills/tree/main/skills/real-sfx
- Earshot: https://github.com/Leonxlnx/earshot

Whoosh em toda passagem (começando 33 frames antes, volume 0.3). A música é cortada no compasso.

### 5.9 Versão 9:16 (mesma edição, sem refazer)
- A mesma composição registrada como `Reels` 1080x1920. O código detecta `vertical = height > width`.
- A FOV garante que 1 unidade continue valendo 1 px:
  ```ts
  fov = vertical ? 2*Math.atan(height/2/(540/Math.tan(20*Math.PI/180)))*180/Math.PI : 40
  ```
- Contexto `VCtx` passado até as cenas. No vertical:
  - frases centralizadas (x = 0) e encolhidas para caber em 820 px de largura;
  - título em escala 0,84;
  - preletores empilhados: a foto em cima (y +420) e o nome logo abaixo (y −290);
  - fundo do preletor em escala 1,7;
  - pessoa centralizada pelo centro visual (centroide do alfa do PNG), compensando o deslize.
- Texto crítico sempre dentro da área segura do Reels: longe do rodapé e da lateral direita.

---

## 6. Preview para aprovação (Remotion Player)

1. Gere o bundle com esbuild:
   ```
   npx esbuild src/player-entry.tsx --bundle --minify --define:process.env.NODE_ENV='"production"' --loader:.json=json --outfile=site/player.js
   ```
   Para o vertical, defina `document.body.dataset.format = "reels"` (1080x1920, aspect 9/16).
2. A página `index.html` define `window.__ASSET_BASE__ = "assets/"`, carrega o `player.js` e lê as mídias de `assets/`.
3. Publique a página e os assets como artifact e atualize o mesmo endereço a cada rodada de ajuste.
   - Componentes de vídeo definidos fora do render (um componente inline remonta o vídeo a cada frame e o preview pisca).
   - `numberOfSharedAudioTags={0}`, música num arquivo de áudio separado e mídias pré-carregadas como blob, em partes de até 20 MiB.
4. Para conferir quadros sem o player, renderize stills:
   ```
   npx remotion still src/index.ts Intro out/f.png --frame=N --gl=swangle --browser-executable=/usr/bin/google-chrome
   ```
   Confira sempre: texto encostando na borda, camadas vazando de uma cena para outra, legibilidade e centralização.

---

## 7. Render no PC do aluno (só depois do "pode renderizar")

Entregue o projeto em zip (ou só a pasta `src` atualizada, se ele já tiver o projeto), com estes passos:

1. Instalar o Node.js 20 ou mais novo (nodejs.org).
2. Abrir a pasta do projeto. Clicar na **barra de endereço** do Explorer, apagar o caminho, digitar `cmd` e apertar Enter. A tela preta abre já na pasta certa.
3. Na primeira vez, rodar:
   ```
   npm install
   ```
4. Render 16:9:
   ```
   npx remotion render src/index.ts Intro out/Evento_16x9.mp4 --codec=h264 --crf=17 --gl=angle --concurrency=1 --timeout=180000
   ```
5. Render 9:16:
   ```
   npx remotion render src/index.ts Reels out/Evento_9x16.mp4 --codec=h264 --crf=17 --gl=angle --concurrency=1 --timeout=180000
   ```

Se ele fechar o cmd, é só repetir o passo 2. O `npm install` não precisa rodar de novo.

---

## 8. Problemas conhecidos e soluções

| Sintoma | Causa | Solução |
|---|---|---|
| Stills pretos no WebGL | textura carregou depois do frame, ou `#include` fora do lugar no shader | `delayRender` até as texturas carregarem e `#include <colorspace_fragment>` no fim do `main` |
| `delayRender timeout` num frame com vídeo (Html5Video) | o render não espera o seek do vídeo | no render, usar `<video>` comum oculto (RawVideo) com seek manual por frame e aguardar `seeked`; no player, usar Html5Video em Sequences |
| Render na nuvem levando horas | WebGL por software | renderizar no PC com `--gl=angle` |
| `ENOTFOUND remotion.media` no still | tentou baixar o Chrome headless | passar `--browser-executable` com o Chrome já instalado |
| Camada de trás aparecendo na cena seguinte | camada distante sem fade | fade das camadas distantes na passagem |
| Profundidade imperceptível | camadas próximas demais | separação total em torno de 2.500 unidades |
| Texto estourando o quadro | camada da frente perto demais | +300 na frente e −2200 atrás |
| Texto deslocado no 9:16 | compensação de traço (x) do 16:9 | no vertical, forçar x = 0 |
| Legenda do vídeo de fundo aparecendo | texto queimado no vídeo | `crop` no shader do fundo para cortar a faixa da legenda |

---

## 9. Lições das rodadas de ajuste (aplicar já na primeira versão)

O que foi corrigido no vídeo original depois do feedback. Faça certo de saída.

**Câmera e texto**
- Nada de balanço de câmera nem texto inclinado. O tremor só aparece na aceleração.
- A profundidade tem que ser perceptível, com cerca de 2.500 de separação entre as camadas. Mesmo assim, a camada da frente não pode estourar o quadro.
- As camadas distantes de uma frase não podem aparecer na cena seguinte.

**Luz e fundo**
- A luz fluida do fundo tem que ser visível e em movimento: blobs fortes, rápida e com a névoa distante mais leve.
- A intensidade das luzes deve ser calibrada nos stills antes de publicar.

**Preletores**
- O glow fica atrás da pessoa, no centro visual dela. Com duas pessoas, fica atrás das duas. Ele aparece com fade já parado na posição final.
- A pessoa é graduada na luz ambiente da cena e não pode parecer recortada e colada.
- O vídeo de fundo do preletor anterior some na passagem. Sem isso, a opacidade do slide seguinte fica errada.
- O vídeo de fundo é centralizado na pessoa pregando, sem legendas, @ ou texto de tela.
- O primeiro nome fica maior e mais forte que o sobrenome.

**No 9:16**
- Tudo centralizado na horizontal.
- O nome sobe para perto da foto.
- Nenhum texto encosta na borda.
- Com duas pessoas, centralize as duas juntas.

**Processo**
- O que foi aprovado não muda: "trava" quer dizer não mexer em nada além do pedido.
- Depois do "pode renderizar", entregue o zip da `src` e o comando. Explique o caminho do cmd passo a passo, para quem não é técnico.

---

## 10. Checklist antes de publicar cada preview

- [ ] Cores, fontes e lettering iguais ao flyer
- [ ] Textos conferidos letra por letra com o que o aluno mandou
- [ ] Toda passagem no compasso e com whoosh
- [ ] Nenhuma camada vazando para a cena seguinte
- [ ] Nada encostando na borda (no 9:16: área segura do Reels)
- [ ] Preletores centralizados, glow atrás, primeiro nome em destaque
- [ ] Nenhum MP4 gerado sem aprovação

---

## 11. Formato curto: flyer animado de evento (até 30 s)

Aprendido na aula "Conferência Fluir" (Lagoinha). Use quando o pedido for um flyer animado curto, só com música.

### 11.1 Material que o aluno organiza em pastas
- Música do vídeo.
- Fotos recortadas (PNG) dos pregadores e dos cantores.
- Referências de background (os fundos que aparecem atrás do flyer).
- Referências visuais de layout de flyers.
- Um vídeo curto (3 a 5 s) de cada pregador e cantor, para o overlay de fundo da cena dele.

### 11.2 Fluxo
1. O aluno estrutura o pedido com a skill `criar-motion`, que monta o prompt.
2. Ele cola o prompt nesta skill e pede: "gere primeiro o storyboard".
3. Storyboard = artes estáticas de cada cena, mais a duração de cada cena e uma prévia da trilha já cortada. Espere a aprovação e aplique os ajustes só nas cenas citadas.
4. Só depois, a animação, com preview no player.

### 11.3 Ordem padrão das cenas
1. Nome do evento: a palavra principal grande e em destaque, "Conferência" menor.
2. Datas e horários.
3. Pregadores juntos.
4. Cantores juntos.
5. Cena final com todos e as informações do evento.

### 11.4 Música
- Duração de 20 a 30 s (24 s funcionou bem).
- Cortes no compasso.
- Trecho mais calmo no nome do evento.
- Pico mais alto da música na entrada dos pregadores e cantores.
- Fechar com o encerramento natural da música.

### 11.5 Tempo de leitura
- Cada cena com 3 a 4 s.
- Uma ou duas palavras: cerca de 1 a 2 s na tela.
- Quatro ou cinco palavras: de 3 a 5 s, no máximo. Mais que isso cansa e a pessoa ignora.

### 11.6 Acertos de layout (fazer certo já no storyboard)
- Texto com respiro até a borda do vídeo.
- Nome perto da pessoa, nunca colado na borda. A fonte dos nomes pode ser menor.
- Fotos das pessoas grandes, com destaque.
- Base dos PNGs com máscara esfumada, sem recorte duro.
- Luz e cor das pessoas graduadas na cor do vídeo de fundo.
- Na cena final, pregadores maiores e em destaque, cantores menores e mais juntos um do outro.
- Espelhar a pessoa quando preciso, para ela olhar para o centro ou para o outro preletor.
- Um preletor nunca fica escondido atrás do outro.

### 11.7 Animação
- Camadas 2D flat em perspectiva 3D, descoladas uma da outra. Nada de extrusão.
- A câmera avança. Na troca de cena, faz antecipação e uma aceleração rápida atravessando o texto, o background e a névoa. Ao chegar na cena nova, desacelera e o texto novo surge.
- Os textos entram de forma elegante.
- As pessoas entram pela lateral, uma de cada vez, com intervalo de 4 a 5 frames. O nome só aparece depois que a pessoa entrou.
- Partículas para reforçar a profundidade.
- Overlay de luzes nas cores do flyer, em movimento no fundo.
- A cada chegada de cena, o vídeo de fundo entra com fade, no ritmo da música.
- Na cena final, pessoas e textos entram escalonados (4 a 5 frames entre um e outro) até formar a cena.
- Depois de entrar, cada pessoa continua deslizando bem devagar na direção em que entrou. Nada fica 100% parado, mas nada gira e nada orbita de forma exagerada.

### 11.8 Erros vistos no preview e como evitar
| Sintoma | Como evitar |
|---|---|
| Texto tremendo | nenhum tremor ou shake nas camadas de texto; posição e escala do texto sem ruído por frame; texturas de texto com mipmap e filtro linear; conferir 3 stills seguidos antes de publicar |
| Base do PNG com recorte duro | máscara em degradê mais longa na parte de baixo da pessoa |
| Pregador sumindo atrás do outro na cena final | separar em x e conferir a sobreposição no último frame |

