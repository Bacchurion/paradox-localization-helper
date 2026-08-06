# Paradox Localization Helper

## Description

Paradox Localization Helper is a Visual Studio Code extension that makes translating Paradox localization YAML lines easier.

Expected line format:

```yaml
 SOME_KEY:0 "Text to translate"
 SOME_KEY: "Text to translate" # Ignored comment
 SOME_KEY: "Text to translate"
 SOME_KEY:0 "Text to translate" # Ignored comment
```

## Usage

1. Open a YAML localization file.
2. Place the cursor on a valid line.
3. Run the translation command:
	- either from the right-click context menu,
	- or with the `Ctrl+Alt+T` shortcut.
4. Enter your translation in the panel, then apply it.

## Interface

![Main interface](images/interface_1.png)

![Translation panel](images/interface_2.png)

## Installation

### From release

1. Download the latest release (vsix file) from this repository
2. In VS Code, open the command palette with `Ctrl+Shift+P`.
3. Run: `Extensions: Install from VSIX`.
4. Select the generated `.vsix` file to install the extension.

### From sources

1. Get the project.
2. From the extension folder, run:

```bash
npm run build
```

This command generates the VSIX file.

3. In VS Code, open the command palette with `Ctrl+Shift+P`.
4. Run: `Extensions: Install from VSIX`.
5. Select the generated `.vsix` file to install the extension.