# Sourced: the settings of .env for the scripts, read by Node like in the rest. What the environment has already counts more
eval "$(node --env-file-if-exists="$root/.env" -e 'for (const k of ["WORK", "IMAGE_COMPRESSION", "TEST_PORT", "CHROME", "SITE", "PACK_LEVEL", "NET", "LAN"]) if (process.env[k]) console.log(`export ${k}=\x27${process.env[k].replaceAll("\x27", "\x27\\\x27\x27")}\x27`)')"
