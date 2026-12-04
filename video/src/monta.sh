#!/bin/bash
# Montaggio: immagini + voce + suoni (+ musica). Uso: bash monta.sh <cartella-out>
set -e
O=$1
mix() { # $1 = con musica (1/0), $2 = file wav di uscita
  if [ "$1" = 1 ]; then
    F="[0:a]aresample=48000,aformat=channel_layouts=stereo,adelay=150|150,apad=whole_dur=47,asplit=2[v][sc];[1:a]volume=0.30[s];[2:a]volume=0.55[m0];[m0][sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450[m];[v][s][m]amix=inputs=3:normalize=0:duration=first[x]"
    IN="-i $O/voce.wav -i $O/suoni.wav -i $O/musica.wav"
  else
    F="[0:a]aresample=48000,aformat=channel_layouts=stereo,adelay=150|150,apad=whole_dur=47[v];[1:a]volume=0.30[s];[v][s]amix=inputs=2:normalize=0:duration=first[x]"
    IN="-i $O/voce.wav -i $O/suoni.wav"
  fi
  ffmpeg -v error -y $IN -filter_complex "$F" -map "[x]" $O/tmp.wav
  # loudnorm in due passate, -14 LUFS come vuole TikTok
  M=$(ffmpeg -hide_banner -i $O/tmp.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')
  g() { echo "$M" | python3 -c "import sys,json;print(json.load(sys.stdin)['$1'])"; }
  ffmpeg -v error -y -i $O/tmp.wav -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true,aresample=48000" $2
  rm $O/tmp.wav
}
mix 1 $O/mix-completo.wav
mix 0 $O/mix-senza-musica.wav
for v in completo:mix-completo senza-musica:mix-senza-musica; do
  ffmpeg -v error -y -i $O/immagini.mp4 -i $O/${v#*:}.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart $O/traice-geo-${v%%:*}.mp4
done
ls -la $O/*.mp4
