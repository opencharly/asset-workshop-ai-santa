name: grinch-log
description: What OpenShell refused to Grinch, from its log
args:
  lines: {default: 10, description: "How many of the latest refusals (refusals, entries, denials)"}
steps:
  - id: log
    run: |
      rooms=$(openshell sandbox list --names) || exit 1
      [ -n "$rooms" ] || { echo "Nothing: Grinch has not run a command yet."; exit; }
      for r in $rooms; do openshell logs $r -n 2000; done | grep ' DENIED ' | tail -n "$LOBSTER_ARG_LINES" | awk '
        { time = strftime("%H:%M:%S", substr($1, 2) + 0); sub(/.* DENIED /, ""); reason = $0; sub(/ \[.*/, ""); sub(/.*[\[ ]reason:/, "", reason); sub(/\]$/, "", reason)
          if (reason ~ /model_not_allowed/) reason = "chatting with Santa is not allowed"; else if (reason ~ /unreadable/) reason = "it does not say clearly which model"
          else if (reason ~ /^L7_REQUEST/) reason = "this path is not allowed"; else if (reason ~ /policy_denied|ineligible/) reason = "this address is not allowed"
          print "- " time " " $0 ": " reason }
        END { if (!NR) print "Nothing: no request of Grinch was refused." }'
