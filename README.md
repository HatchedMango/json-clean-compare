# json-clean-compare README

Adds the "File: Compare JSON Files" command to the command palette, allowing the user to select two JSON files to compare. The JSON in each file is recursively sorted and ids are removed. Optionally the user can enter a comma separated list of additional properties to exclude.

## Extension Settings

This extension contributes the following settings:

- `jsonCleanCompare.globalExcludeKeys`: List of properties to exclude in all comparisons. Default: ["id"]
- `jsonCleanCompare.shouldPromptForAdditionalExcludeKeys`: Setting this to false disables the prompt for additional exclude keys. Default: true

**Enjoy!**
