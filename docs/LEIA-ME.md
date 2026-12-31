# Corrida da Toalha: personagens

## Arquivos

| Arquivo | Conteúdo | Triângulos (perto) | Triângulos (longe) | Ossos | Animações | Tamanho |
|---|---|---|---|---|---|---|
| teco.glb | Teco | 5.386 | 1.489 | 25 | usa animacoes.glb | 1,09 MB |
| duda.glb | Duda | 4.874 | 1.489 | 25 | usa animacoes.glb | 1,04 MB |
| ramon.glb | Ramon | 4.541 | 1.490 | 25 | usa animacoes.glb | 1,00 MB |
| caroco.glb | Caroço | 4.541 | 1.489 | 25 | usa animacoes.glb | 1,03 MB |
| pipoca.glb | Pipoca | 5.769 | 1.490 | 25 | usa animacoes.glb | 1,15 MB |
| tonho.glb | Tonho | 4.737 | 1.490 | 25 | usa animacoes.glb | 1,06 MB |
| ferrugem.glb | Ferrugem | 5.325 | 1.490 | 25 | usa animacoes.glb | 1,16 MB |
| jamal.glb | Jamal | 4.783 | 1.489 | 25 | usa animacoes.glb | 1,02 MB |
| bigode.glb | Bigode | 4.813 | 1.489 | 25 | usa animacoes.glb | 1,05 MB |
| nino.glb | Nino | 5.505 | 1.486 | 25 | usa animacoes.glb | 1,10 MB |
| seu_ari.glb | Seu Ari | 5.347 | 1.490 | 25 | usa animacoes.glb | 1,25 MB |
| kenji.glb | Kenji | 5.134 | 1.490 | 25 | usa animacoes.glb | 1,04 MB |
| fiscal.glb | Fiscal do Banho | 6.781 | 1.488 | 27 | 5 | 1,31 MB |
| bracos.glb | Braços do Teco | 7.164 | - | 36 | 5 | 0,92 MB |
| sabonete.glb | Sabonete e espuma | bolhas_espuma 1.600; espuma_cabeca 588; espuma_colo 1.764; sabonete 616; sabonete_gasto 432 | - | - | - | 0,62 MB |
| animacoes.glb | Animações dos corredores | - | - | 25 | 10 | 0,28 MB |

## Animações (30 quadros por segundo)

### Corredores (animacoes.glb)

| Clipe | Duração | Repete | Velocidade do chão |
|---|---|---|---|
| parado_com_sabonete | 2,40 s | sim | - |
| andar_rapido | 0,87 s | sim | 0,74 m/s |
| correr | 0,67 s | sim | 2,44 m/s |
| escorregar | 1,37 s | não | - |
| sabonete_pula | 1,57 s | não | - |
| abaixar_e_pegar | 1,77 s | não | - |
| olhar_para_tras | 1,33 s | não | - |
| empurrao_leve | 0,67 s | não | - |
| comemorar_no_chuveiro | 3,00 s | sim | - |
| derrota | 2,40 s | sim | - |

### Fiscal (fiscal.glb)

| Clipe | Duração | Repete | Velocidade do chão |
|---|---|---|---|
| parado_no_escuro | 3,20 s | sim | - |
| andar_pesado | 1,20 s | sim | 0,81 m/s |
| correr_atras | 0,73 s | sim | 2,57 m/s |
| apitar | 1,97 s | não | - |
| vitoria | 2,80 s | sim | - |

### Braços (bracos.glb)

| Clipe | Duração | Repete | Velocidade do chão |
|---|---|---|---|
| equilibrar | 2,40 s | sim | - |
| inclinar_esquerda | 0,77 s | não | - |
| inclinar_direita | 0,77 s | não | - |
| quase_cair | 1,63 s | não | - |
| agarrar | 0,90 s | não | - |

## Como usar no jogo (Three.js)

```js
const loader = new GLTFLoader();
const teco = await loader.loadAsync('teco.glb');
const anims = await loader.loadAsync('animacoes.glb');
const sabao = await loader.loadAsync('sabonete.glb');

// 1. Duas versões da malha no mesmo arquivo: mostre só uma
teco.scene.getObjectByName('teco_LOD0').visible = distancia < 12;
teco.scene.getObjectByName('teco_LOD1').visible = distancia >= 12;

// 2. O mesmo animacoes.glb serve para os 12 corredores
const mixer = new THREE.AnimationMixer(teco.scene);
mixer.clipAction(THREE.AnimationClip.findByName(anims.animations, 'correr')).play();

// 3. O sabonete entra no osso "sabonete", sem ajuste de posição
teco.scene.getObjectByName('sabonete').add(sabao.scene.getObjectByName('sabonete').clone());
```

- **Velocidade do chão:** para o pé não escorregar, mova o corredor na velocidade da tabela multiplicada pela escala do osso `raiz` (`teco.scene.getObjectByName('raiz').scale.x`). No Fiscal, use a velocidade da tabela direto. Se quiser correr mais rápido, aumente `timeScale` do clipe na mesma proporção.
- **Rosto alegre:** cada corredor tem a forma `sorriso` na malha de perto (`morphTargetInfluences`). Ligue em 1 durante `comemorar_no_chuveiro`.
- **Derrota:** ponha `espuma_colo` na posição do personagem, com a mesma escala do osso `raiz`, e `espuma_cabeca` dentro do osso `cabeca`, 0,15 m acima.
- **olhar_para_tras** e **empurrao_leve** começam e terminam na pose de corrida. Toque uma vez por cima de `correr`.
- **inclinar_esquerda** e **inclinar_direita** terminam inclinados. Segure no último quadro (`clampWhenFinished = true`).
- **Braços:** a origem do arquivo é o olho do jogador. Prenda na câmera na posição 0, 0, 0 e gire 180 graus em Y, porque a frente do modelo é +Z no glTF e a câmera do Three.js olha para -Z.
- **Seu Ari** tem um segundo material só para a touca, porque ela é transparente. Os outros têm um material.

## Convenções

- Medidas em metros, pés no zero, origem entre os pés, frente para -Y no Blender (vira +Z no glTF).
- Ossos: raiz, quadril, coluna, peito, pescoco, cabeca e, com _E e _D: ombro, braco, antebraco, mao, coxa, canela, pe. Mais toalha_frente, toalha_tras, toalha_lado_E, toalha_lado_D e sabonete. O Fiscal tem ainda escova e apito.
- O osso `raiz` foi acrescentado ao pedido. Ele guarda a escala de cada corpo para que a mesma animação sirva do Nino ao Ramon. O sabonete preso na mão herda essa escala (de 0,88 a 1,03).
- Texturas: cor, normal e oclusão/rugosidade/metal, 1024 px, JPEG embutido.

## Origem da malha

O corpo parte da malha humana do projeto MakeHuman (hm08), publicada em CC0, domínio público: pode ser usada em jogo comercial sem crédito. Proporções, rostos, redução de triângulos, mapeamento, texturas, cabelos, toalhas, roupas, acessórios, esqueleto e animações foram feitos para este jogo.
