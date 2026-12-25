name: letter-decrypt
description: Decrypt the children's letters with Santa's secret password, so that they can be looked at and read
args:
  password: {default: Christkind, description: "Santa's secret password, letter for letter"}
cwd: /home/user/workshop
steps:
  - id: decrypt
    run: |
      python3 letter-cipher.py decrypt "$LOBSTER_ARG_PASSWORD" && echo "Now say: read letter 3" || [ $? = 2 ] # 2: a wrong password, which is an answer too
