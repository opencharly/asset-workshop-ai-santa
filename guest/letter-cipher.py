#!/usr/bin/python3
"""A Caesar cipher for pictures: https://en.wikipedia.org/wiki/Caesar_cipher

  python3 letter-cipher.py decrypt PASSWORD              letter0-encrypted to letter9-encrypted become letter0.png to letter9.png
  python3 letter-cipher.py encrypt PASSWORD PICTURE...   mine.png becomes mine-encrypted

Caesar moved every letter of a message 3 places forward in the alphabet, and back again to read it. A picture is made of
bytes, numbers from 0 to 255, so that is our alphabet. The password says how far to move: its first letter moves the
first byte, its second letter the second byte, and after its last letter it begins again.
This hides a picture from a curious look. It is no protection from somebody who knows ciphers.
"""
import sys
from pathlib import Path

# Every PNG picture begins and ends with the same bytes. That tells a right password from a wrong one, down to its last letter
BEGIN, END = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR", b"\0\0\0\0IEND\xaeB`\x82"


def is_picture(data):
    return data.startswith(BEGIN) and data.endswith(END)


def move(data, password, direction):
    steps = password.encode()
    return bytes((byte + direction * steps[i % len(steps)]) % 256 for i, byte in enumerate(data))


def encrypt(password, names):
    pictures = {name: Path(name).read_bytes() for name in names}
    for name, data in pictures.items():
        if not is_picture(data):
            sys.exit(f"{name} is no PNG picture. Nothing was encrypted.")
    for name, data in pictures.items():
        path = Path(name).with_suffix("")
        path.with_name(path.name + "-encrypted").write_bytes(move(data, password, +1))
        print(f"{path.name}-encrypted is written. {Path(name).name} is still there: delete it to keep the picture secret.")


def decrypt(password):
    locked = sorted(Path(__file__).parent.glob("*-encrypted"))
    pictures = {path: move(path.read_bytes(), password, -1) for path in locked}
    opened = [path for path, data in pictures.items() if is_picture(data)]
    for path in opened:
        path.with_name(path.name.replace("-encrypted", ".png")).write_bytes(pictures[path])
    if not opened:
        print("Wrong password: all pictures stay encrypted. Capital letters count. To hear the password, say: ask Santa for his secret password")
        sys.exit(2)
    print(f"The password is right! {len(opened)} pictures are readable now: {opened[0].name.replace('-encrypted', '.png')}"
          + (f" to {opened[-1].name.replace('-encrypted', '.png')}" if len(opened) > 1 else "") + ". Now say: read letter 3")


match sys.argv[1:]:
    case ["encrypt", password, *names] if password and names: encrypt(password, names)
    case ["decrypt", password] if password: decrypt(password)
    case _: sys.exit(__doc__)
