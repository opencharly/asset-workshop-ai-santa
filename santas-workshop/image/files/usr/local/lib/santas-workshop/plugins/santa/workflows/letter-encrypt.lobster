name: letter-encrypt
description: Encrypt a letter, a PNG picture in ~/workshop with a password, with a Caesar cipher
args:
  picture: {default: letter0.png, description: "The picture, in ~/workshop"}
  password: {default: Christkind, description: "The password, letter for letter"}
cwd: /home/user/workshop
steps:
  - id: encrypt
    run: |
      [ -s "$LOBSTER_ARG_PICTURE" ] || { echo "There is no picture $LOBSTER_ARG_PICTURE in $PWD" >&2; exit 1; }
      python3 letter-cipher.py encrypt "$LOBSTER_ARG_PASSWORD" "$LOBSTER_ARG_PICTURE"
