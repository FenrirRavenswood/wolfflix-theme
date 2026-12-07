# Modèles de la page Santé WolfFlix

Servent à reconnaître la langue parlée d'une piste audio dont la langue n'est pas écrite dans le fichier
(page Santé → « Écouter les pistes inconnues »). Tout se passe dans le navigateur.

- `whisper-tiny-encodeur.int8.onnx` : encodeur de **Whisper tiny** (OpenAI, licence MIT,
  https://github.com/openai/whisper), export ONNX quantifié de **k2-fsa/sherpa-onnx** (Apache 2.0,
  https://github.com/k2-fsa/sherpa-onnx, archive `sherpa-onnx-whisper-tiny`).
- `whisper-tiny-langue.int8.onnx` : décodeur du même modèle, réduit à la seule détection de la langue
  (vocabulaire ramené au jeton de début et aux 99 jetons de langue), puis quantifié en 8 bits.
- `mel80.bin` : filtres « mel » (80 × 201, float32) identiques à ceux de Whisper.
- `langues.txt` : codes des 99 langues, dans l'ordre des sorties du décodeur.

Licence MIT de Whisper : Copyright (c) 2022 OpenAI. Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation files, to deal in the Software without restriction,
subject to including this copyright notice and permission notice in all copies or substantial portions.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
