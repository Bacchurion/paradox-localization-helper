// @ts-check
const vscode = require('vscode');

// Détecte la langue cible depuis le nom du fichier
function getLanguageFromFilename(filename) {
  const lowerName = filename.toLowerCase();
  
  if (lowerName.includes('french') || lowerName.includes('_fr.') || lowerName.includes('_fr_')) {
    return 'fr';
  }
  if (lowerName.includes('german') || lowerName.includes('_de.') || lowerName.includes('_de_')) {
    return 'de';
  }
  if (lowerName.includes('spanish') || lowerName.includes('_es.') || lowerName.includes('_es_')) {
    return 'es';
  }
  if (lowerName.includes('italian') || lowerName.includes('_it.') || lowerName.includes('_it_')) {
    return 'it';
  }
  
  // Default: anglais
  return 'en';
}

function getUiLanguage(vscodeLanguage) {
  const lang = (vscodeLanguage || '').toLowerCase();
  if (lang.startsWith('fr')) return 'fr';
  if (lang.startsWith('de')) return 'de';
  if (lang.startsWith('es')) return 'es';
  return 'en';
}

function activate(context) {
  let panel; // Variable pour stocker le panel persistant
  let currentCtx = {}; // Contexte mutable partagé avec le message handler

  let disposable = vscode.commands.registerCommand('paradox-localization-helper.translateLine', async () => {
    const uiLang = getUiLanguage(vscode.env.language);
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showErrorMessage(i18n[uiLang].noActiveEditor);
      return;
    }

    const document = editor.document;
    const selection = editor.selection;
    const lineNumber = selection.isEmpty ? selection.active.line : selection.start.line;
    const line = document.lineAt(lineNumber);

    // Parse la ligne YAML pour extraire la clé et le texte original
    const lineText = line.text;
    const match = lineText.match(/^(\s*)([^:]+):\s*(?:(\d+)\s+)?"((?:\\.|[^"\\])*)"(\s*#.*)?\s*$/);

    if (!match) {
      vscode.window.showErrorMessage(i18n[uiLang].invalidLineFormat);
      return;
    }

    const [, indent, key, number, originalText, trailingComment] = match;

    // Langue de traduction basée sur le nom du fichier
    const targetLang = getLanguageFromFilename(document.fileName);

    // Mettre à jour le contexte mutable (utilisé par le message handler)
    currentCtx = { indent, key, number, originalText, trailingComment, lineNumber, uiLang, targetLang, documentUri: document.uri.toString() };

    // Si le panel existe déjà, mettre à jour son contenu et le révéler
    if (panel) {
      panel.title = `Traduire: ${key}`;
      panel.webview.html = getWebviewContent(key, originalText, uiLang);
      panel.reveal(vscode.ViewColumn.Beside);
      return;
    }

    // Créer et afficher le webview
    panel = vscode.window.createWebviewPanel(
      'paradoxLocalizationHelper',
      `Traduire: ${key}`,
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true
      }
    );

    // Réinitialiser la variable quand le panel est fermé
    panel.onDidDispose(() => {
      panel = undefined;
    });

    // Gérer les messages du webview — lit toujours currentCtx pour avoir les données à jour
    panel.webview.onDidReceiveMessage(
      async (message) => {
        const { indent, key, number, trailingComment, lineNumber, uiLang, originalText, targetLang, documentUri } = currentCtx;
        
        if (message.command === 'submit') {
          if (!documentUri) {
            vscode.window.showErrorMessage(i18n[uiLang].noActiveEditor);
            return;
          }

          const targetUri = vscode.Uri.parse(documentUri);
          const targetDocument = await vscode.workspace.openTextDocument(targetUri);

          // Vérifier que la ligne est toujours valide dans le document source
          if (lineNumber >= targetDocument.lineCount) {
            vscode.window.showErrorMessage(i18n[uiLang].invalidLineFormat);
            return;
          }

          const translation = message.translation;

          // Créer la nouvelle ligne
          const numberPart = number ? `${number} ` : '';
          const commentPart = trailingComment || '';
          const newLine = `${indent}${key}:${numberPart}"${translation}"${commentPart}`;

          // Remplacer la ligne dans le document source (même s'il n'est pas actif)
          const currentLineText = targetDocument.lineAt(lineNumber).text;
          const range = new vscode.Range(
            new vscode.Position(lineNumber, 0),
            new vscode.Position(lineNumber, currentLineText.length)
          );

          const workspaceEdit = new vscode.WorkspaceEdit();
          workspaceEdit.replace(targetUri, range, newLine);
          const success = await vscode.workspace.applyEdit(workspaceEdit);

          if (success) {
            vscode.window.showInformationMessage(i18n[uiLang].successMsg);
            panel.dispose();
          }
        } else if (message.command === 'cancel') {
          panel.dispose();
        } else if (message.command === 'copilotSuggest') {
          await handleCopilotSuggest(panel, message, originalText, key, uiLang, targetLang);
        }
      }
    );

    const htmlContent = getWebviewContent(key, originalText, uiLang);
    panel.webview.html = htmlContent;
  });

  context.subscriptions.push(disposable);
}

const i18n = {
  en: {
    title: 'Key',
    originalText: 'Original text',
    yourTranslation: 'Your translation',
    placeholder: 'Enter your translation here...',
    characters: 'characters',
    cancel: 'Cancel',
    submit: 'Apply',
    emptyWarning: 'Please enter a translation',
    successMsg: 'Translation applied ✓',
    copilotBtn: 'Suggest with Copilot',
    useOriginalBtn: 'Use Original Text',
    copilotLoading: 'Asking Copilot...',
    copilotError: 'Failed to get Copilot suggestion',
    copilotNoModels: 'No AI models available. Please install GitHub Copilot.',
    noActiveEditor: 'No active editor',
    invalidLineFormat: 'Unrecognized line format. Use: key:number "text" or key: "text"',
  },
  de: {
    title: 'Schlüssel',
    originalText: 'Originaltext',
    yourTranslation: 'Deine Übersetzung',
    placeholder: 'Gib hier deine Übersetzung ein...',
    characters: 'Zeichen',
    cancel: 'Abbrechen',
    submit: 'Anwenden',
    emptyWarning: 'Bitte gib eine Übersetzung ein',
    successMsg: 'Übersetzung angewendet ✓',
    copilotBtn: 'Mit Copilot vorschlagen',
    useOriginalBtn: 'Originaltext uebernehmen',
    copilotLoading: 'Copilot wird gefragt...',
    copilotError: 'Fehler beim Copilot-Vorschlag',
    copilotNoModels: 'Keine KI-Modelle verfügbar. Bitte installiere GitHub Copilot.',
    noActiveEditor: 'Kein aktiver Editor',
    invalidLineFormat: 'Unbekanntes Zeilenformat. Verwende: schluessel:nummer "text" oder schluessel: "text"',
  },
  es: {
    title: 'Clave',
    originalText: 'Texto original',
    yourTranslation: 'Tu traducción',
    placeholder: 'Introduce tu traducción aquí...',
    characters: 'caracteres',
    cancel: 'Cancelar',
    submit: 'Aplicar',
    emptyWarning: 'Introduce una traducción',
    successMsg: 'Traducción aplicada ✓',
    copilotBtn: 'Sugerir con Copilot',
    useOriginalBtn: 'Usar texto original',
    copilotLoading: 'Consultando a Copilot...',
    copilotError: 'Error al obtener sugerencia de Copilot',
    copilotNoModels: 'No hay modelos de IA disponibles. Instala GitHub Copilot.',
    noActiveEditor: 'No hay un editor activo',
    invalidLineFormat: 'Formato de linea no reconocido. Usa: clave:numero "texto" o clave: "texto"',
  },
  fr: {
    title: 'Clé',
    originalText: 'Texte original',
    yourTranslation: 'Votre traduction',
    placeholder: 'Entrez votre traduction ici...',
    characters: 'caractères',
    cancel: 'Annuler',
    submit: 'Valider',
    emptyWarning: 'Veuillez entrer une traduction',
    successMsg: 'Traduction appliquée ✓',
    copilotBtn: 'Proposer avec Copilot',
    useOriginalBtn: 'Reprendre texte original',
    copilotLoading: 'Demande à Copilot...',
    copilotError: 'Erreur lors de la suggestion Copilot',
    copilotNoModels: 'Aucun modèle d\'IA disponible. Installez GitHub Copilot.',
    noActiveEditor: 'Aucun éditeur actif',
    invalidLineFormat: 'Format de ligne non reconnu. Utilisez: clé:numéro "texte" ou clé: "texte"',
  },
};

async function handleCopilotSuggest(panel, message, originalText, key, uiLang, targetLang) {
  try {
    // Get available language models
    const models = await vscode.lm.selectChatModels();
    if (models.length === 0) {
      panel.webview.postMessage({
        command: 'copilotResponse',
        error: i18n[uiLang].copilotNoModels
      });
      return;
    }

    const model = models[0];
    
    // Configuration de traduction selon la langue cible détectée
    const translationConfigs = {
      'fr': {
        source: 'English',
        sourceName: 'anglais',
        target: 'French',
        targetName: 'français',
        systemPrompt: 'Tu es un traducteur expert pour le jeu vidéo Crusader Kings 3. Tu traduis UNIQUEMENT du texte anglais EN FRANÇAIS. Réponds avec la traduction pure, sans explications, sans reformatage. Préserve EXACTEMENT le formatage du texte source : les séquences d\'échappement comme \\n, \\t, etc. doivent rester LITTÉRALES. Les tags entre crochets (ex: [title|E], [person.GetNameNoTier]) ne doivent JAMAIS être traduits et doivent rester strictement identiques, sauf règle suivante : si un tag se termine par |E, transforme-le en |El UNIQUEMENT si ce tag n\'est pas le premier mot de la valeur. IMPORTANT : ne JAMAIS ajouter le suffixe |E s\'il n\'est pas déjà présent dans le texte original.',
        userPrompt: (text, k) => `Traduis ce texte anglais en français pour un mod CK3 (clé: ${k}):\n"${text}"\n\nRéponds UNIQUEMENT avec la traduction française, mot pour mot, sans rien ajouter. Préserve EXACTEMENT les séquences d'échappement (\\n, \\t, etc.) du texte source. Les tags ne se traduisent jamais. Si un tag a le suffixe |E, remplace-le par |El uniquement quand le tag n'est pas le premier mot de la valeur. IMPORTANT : ne JAMAIS ajouter le suffixe |E s'il n'est pas déjà présent dans le texte original.`
      },
      'de': {
        source: 'English',
        sourceName: 'anglais',
        target: 'German',
        targetName: 'allemand',
        systemPrompt: 'You are an expert translator for the video game Crusader Kings 3. You translate ONLY English text to German. Respond with the pure translation, without quotes, without explanations, without reformatting. Preserve EXACTLY the formatting of the source text: escape sequences like \\n, \\t, etc. must remain LITERAL. Tags in brackets (for example [title|E], [person.GetNameNoTier]) must NEVER be translated and must remain unchanged, except for this rule: if a tag ends with |E, convert it to |El ONLY if that tag is not the first word of the value. IMPORTANT: NEVER add the |E suffix if it is not already present in the original text.',
        userPrompt: (text, k) => `Translate this English text to German for a CK3 mod (key: ${k}):\n"${text}"\n\nRespond ONLY with the German translation, word for word, without adding anything. Preserve EXACTLY the escape sequences (\\n, \\t, etc.) from the source text. Tags are never translated. If a tag has the |E suffix, change it to |El only when the tag is not the first word of the value. IMPORTANT: NEVER add the |E suffix if it is not already present in the original text.`
      },
      'es': {
        source: 'English',
        sourceName: 'anglais',
        target: 'Spanish',
        targetName: 'espagnol',
        systemPrompt: 'You are an expert translator for the video game Crusader Kings 3. You translate ONLY English text to Spanish. Respond with the pure translation, without quotes, without explanations, without reformatting. Preserve EXACTLY the formatting of the source text: escape sequences like \\n, \\t, etc. must remain LITERAL. Tags in brackets (for example [title|E], [person.GetNameNoTier]) must NEVER be translated and must remain unchanged, except for this rule: if a tag ends with |E, convert it to |El ONLY if that tag is not the first word of the value. IMPORTANT: NEVER add the |E suffix if it is not already present in the original text.',
        userPrompt: (text, k) => `Translate this English text to Spanish for a CK3 mod (key: ${k}):\n"${text}"\n\nRespond ONLY with the Spanish translation, word for word, without adding anything. Preserve EXACTLY the escape sequences (\\n, \\t, etc.) from the source text. Tags are never translated. If a tag has the |E suffix, change it to |El only when the tag is not the first word of the value. IMPORTANT: NEVER add the |E suffix if it is not already present in the original text.`
      },
      'en': {
        source: 'French',
        sourceName: 'français',
        target: 'English',
        targetName: 'anglais',
        systemPrompt: 'You are an expert translator for the video game Crusader Kings 3. You translate ONLY French text to English. Respond with the pure translation, without quotes, without explanations, without reformatting. Preserve EXACTLY the formatting of the source text: escape sequences like \\n, \\t, etc. must remain LITERAL. Tags in brackets (for example [title|E], [person.GetNameNoTier]) must NEVER be translated and must remain unchanged, except for this rule: if a tag ends with |E, convert it to |El ONLY if that tag is not the first word of the value. IMPORTANT: NEVER add the |E suffix if it is not already present in the original text.',
        userPrompt: (text, k) => `Translate this French text to English for a CK3 mod (key: ${k}):\n"${text}"\n\nRespond ONLY with the English translation, word for word, without adding anything. Preserve EXACTLY the escape sequences (\\n, \\t, etc.) from the source text. Tags are never translated. If a tag has the |E suffix, change it to |El only when the tag is not the first word of the value. IMPORTANT: NEVER add the |E suffix if it is not already present in the original text.`
      }
    };

    const config = translationConfigs[targetLang] || translationConfigs['en'];
    const systemPrompt = config.systemPrompt;
    const userPrompt = config.userPrompt(originalText, key);

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ];

    const chatResponse = await model.sendRequest(messages, {}, new vscode.CancellationTokenSource().token);

    // Extract text from response
    let suggestion = '';
    for await (const chunk of chatResponse.text) {
      suggestion += chunk;
    }

    suggestion = suggestion.trim().replace(/^["']|["']$/g, '');

    panel.webview.postMessage({
      command: 'copilotResponse',
      suggestion: suggestion
    });
  } catch (error) {
    panel.webview.postMessage({
      command: 'copilotResponse',
      error: i18n[uiLang].copilotError + ': ' + error.message
    });
  }
}

function getWebviewContent(key, originalText, lang = 'en') {
  const t = i18n[lang];
  const renderedOriginalText = renderOriginalText(originalText);
  const originalTextJs = JSON.stringify(originalText);
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>CK3 Translator</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        html, body {
            height: 100%;
            overflow: hidden;
            max-width: 100%;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            padding: 16px;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            background-color: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
        }

        .container {
            display: flex;
            flex-direction: column;
            gap: 12px;
            flex: 1;
            min-height: 0;
        }

        .header {
            border-bottom: 2px solid var(--vscode-focusBorder);
            padding-bottom: 10px;
        }

        .header h2 {
            font-size: 14px;
            font-weight: 600;
            margin-bottom: 5px;
        }

        .key-display {
            font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
            font-size: 12px;
            color: var(--vscode-editor-foreground);
            background: var(--vscode-textCodeBlock-background);
            padding: 8px;
            border-radius: 4px;
            word-break: break-all;
        }

        .content {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
            align-items: stretch;
            min-width: 0;
            overflow: hidden;
            flex: 1;
            min-height: 0;
        }

        .panel {
            display: flex;
            flex-direction: column;
            gap: 8px;
            min-width: 0;
            width: 100%;
            min-height: 0;
        }

        .panel label {
            font-size: 12px;
            font-weight: 600;
            color: var(--vscode-foreground);
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }

        .translation-wrapper {
            position: relative;
            border-radius: 4px;
            flex: 1;
            min-height: 0;
        }

        .translation-backdrop {
            display: none;
        }

        .translation-backdrop .key-highlight {
            display: none;
        }

        #translationText {
            padding: 12px;
            border: 1px solid var(--vscode-input-border);
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
            font-size: 12px;
            line-height: 1.6;
            border-radius: 4px;
            resize: none !important;
            width: 100%;
            height: 100%;
            box-sizing: border-box;
            overflow-y: auto;
        }

        #translationText:focus {
            outline: none;
            border-color: var(--vscode-focusBorder);
            box-shadow: 0 0 0 1px var(--vscode-focusBorder);
        }

        .buttons {
            display: flex;
            gap: 10px;
            justify-content: flex-end;
            margin-top: 10px;
            padding-top: 15px;
            border-top: 1px solid var(--vscode-focusBorder);
        }

        button {
            padding: 8px 16px;
            border: none;
            border-radius: 4px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: background-color 0.2s;
        }

        #submitBtn {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
        }

        #submitBtn:hover {
            background: var(--vscode-button-hoverBackground);
        }

        #submitBtn:active {
            transform: scale(0.98);
        }

        #cancelBtn {
            background: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
        }

        #cancelBtn:hover {
            background: var(--vscode-button-secondaryHoverBackground);
        }

        #copilotBtn {
            background: rgba(88, 166, 255, 0.2);
            color: #5aa6ff;
            border: 1px solid #5aa6ff;
        }

        #copilotBtn:hover:not(:disabled) {
            background: rgba(88, 166, 255, 0.3);
        }

        #copilotBtn:disabled {
            opacity: 0.6;
            cursor: not-allowed;
        }

        #useOriginalBtn {
          margin-right: auto;
          background: var(--vscode-button-secondaryBackground);
          color: var(--vscode-button-secondaryForeground);
        }

        #useOriginalBtn:hover {
          background: var(--vscode-button-secondaryHoverBackground);
        }


        #originalText {
            display: block;
            padding: 12px;
            border: 1px solid var(--vscode-input-border);
            background: var(--vscode-editor-background);
            color: var(--vscode-descriptionForeground);
            font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
            font-size: 12px;
            line-height: 1.6;
            border-radius: 4px;
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            user-select: text;
            word-wrap: break-word;
            white-space: pre-wrap;
            width: 100%;
            box-sizing: border-box;
        }

        #originalText .dynamic-key {
            color: #ff6b6b !important;
            background: rgba(255, 107, 107, 0.15) !important;
            cursor: pointer;
        }

        @media (max-width: 600px) {
            .content {
                grid-template-columns: 1fr;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>${t.title}</h2>
            <div class="key-display">${escapeHtml(key)}</div>
        </div>

        <div class="content">
            <div class="panel">
                <label>${t.originalText}</label>
                <div id="originalText">${renderedOriginalText}</div>
            </div>

            <div class="panel">
                <label>${t.yourTranslation}</label>
                <div class="translation-wrapper">
                    <textarea id="translationText" placeholder="${t.placeholder}"></textarea>
                </div>

            </div>
        </div>

        <div class="buttons">
          <button id="useOriginalBtn">${t.useOriginalBtn}</button>
            <button id="copilotBtn">${t.copilotBtn}</button>
            <button id="cancelBtn">${t.cancel}</button>
            <button id="submitBtn">${t.submit}</button>
        </div>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        const textarea = document.getElementById('translationText');
        const originalTextDiv = document.getElementById('originalText');
        const submitBtn = document.getElementById('submitBtn');
        const cancelBtn = document.getElementById('cancelBtn');
        const copilotBtn = document.getElementById('copilotBtn');
        const useOriginalBtn = document.getElementById('useOriginalBtn');
        const originalRawText = ${originalTextJs};

        // Vérifier que tous les éléments existent
        if (!textarea || !originalTextDiv || !submitBtn || !cancelBtn || !copilotBtn || !useOriginalBtn) {
            console.error('Elements not found in DOM');
        }



        // Handle Copilot suggestion
        if (copilotBtn) {
            copilotBtn.addEventListener('click', async () => {
                copilotBtn.disabled = true;
                const originalText = copilotBtn.textContent;
                copilotBtn.textContent = '${t.copilotLoading}';

                vscode.postMessage({
                    command: 'copilotSuggest'
                });
            });
        }

        // Handle Copilot response
        window.addEventListener('message', (event) => {
            const message = event.data;
            if (message.command === 'copilotResponse') {
                copilotBtn.disabled = false;
                copilotBtn.textContent = '${t.copilotBtn}';

                if (message.error) {
                    vscode.postMessage({
                        command: 'log',
                        level: 'error',
                        message: message.error
                    });
                    alert(message.error);
                } else if (message.suggestion) {
                    textarea.value = message.suggestion;
                    textarea.focus();
                }
            }
        });

        // Insert key from original text at cursor position
        if (originalTextDiv) {
            originalTextDiv.addEventListener('click', (e) => {
                if (!e.target.classList.contains('dynamic-key')) return;
                const keyText = e.target.textContent;
                const start = textarea.selectionStart;
                const end = textarea.selectionEnd;
                textarea.value = textarea.value.substring(0, start) + keyText + textarea.value.substring(end);
                textarea.selectionStart = textarea.selectionEnd = start + keyText.length;
                textarea.focus();
            });
        }

        if (textarea) {
            textarea.focus();
        }

        if (submitBtn) {
            submitBtn.addEventListener('click', () => {
                const translation = textarea.value.trim();
                if (!translation) {
                    alert('${t.emptyWarning}');
                    return;
                }
                vscode.postMessage({
                    command: 'submit',
                    translation: translation
                });
            });
        }

        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                vscode.postMessage({ command: 'cancel' });
            });
        }

        if (useOriginalBtn) {
          useOriginalBtn.addEventListener('click', () => {
            textarea.value = originalRawText;
            textarea.focus();
          });
        }

        if (textarea) {
            textarea.addEventListener('keydown', (e) => {
                if (e.ctrlKey && e.key === 'Enter') {
                    if (submitBtn) submitBtn.click();
                }
            });
        }
    </script>
</body>
</html>`;
}

function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

function renderOriginalText(text) {
    return escapeHtml(text).replace(/\[([^\]]+)\]/g, '<span class="dynamic-key">[$1]</span>');
}

module.exports = { activate, deactivate: () => {} };
