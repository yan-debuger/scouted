#!/bin/bash
# Run the Junie CLI (JetBrains coding agent). Uses $JUNIE if set, otherwise `junie` on PATH.
exec "${JUNIE:-junie}" --skip-update-check "$@"
