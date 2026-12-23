name: read-letter
description: Santa's model reads a picture of a letter and calls its tool to send the gift
args:
  picture: {default: letter0.png, description: "The picture, in ~/workshop: letter0.png to letter9.png, or one of your own"}
cwd: /home/user/workshop
steps:
  - id: show
    run: '[ -s "$LOBSTER_ARG_PICTURE" ] || { echo "There is no picture $LOBSTER_ARG_PICTURE in $PWD" >&2; exit 1; }; show-letter "Santa''s model is looking at the letter…" <"$LOBSTER_ARG_PICTURE"'
  - id: read
    run: santa-chat read "$LOBSTER_ARG_PICTURE"; code=$?; show-letter </dev/null; exit $code
