name: letter-read
description: Santa's model reads a picture of a letter and calls its tool to send the gift. It takes some seconds, and longer when the model has to be loaded first.
args:
  picture: {default: letter0.png, description: "The picture, in ~/workshop: letter0.png to letter9.png, or one of your own"}
cwd: /home/user/workshop
steps:
  - id: read
    run: |
      p=$LOBSTER_ARG_PICTURE
      if [ ! -s "$p" ] && [ -s "${p%.png}-encrypted" ]; then
        echo "This letter is still encrypted. Ask Santa for his secret password, then say: decrypt the letters with PASSWORD"; exit; fi
      [ -s "$p" ] || { echo "There is no picture $p in $PWD" >&2; exit 1; }
      letter-show "Santa's model is looking at the letter…" <"$p"; model-chat read "$p"; code=$?; letter-show </dev/null; exit $code
