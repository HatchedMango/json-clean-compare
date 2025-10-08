import * as vscode from "vscode";
import * as path from "path";

function normalizeJson(obj: any, excludedKeys: string[]): any {
  if (Array.isArray(obj)) {
    return obj.map((value) => normalizeJson(value, excludedKeys));
  } else if (obj && typeof obj === "object") {
    const sorted: any = {};
    Object.keys(obj)
      .filter((k) => !excludedKeys.includes(k))
      .sort()
      .forEach((k) => {
        sorted[k] = normalizeJson(obj[k], excludedKeys);
      });
    return sorted;
  }
  return obj;
}

// Storage for virtual file contents
const virtualFileMap = new Map<string, string>();
const onDidChangeEmitter = new vscode.EventEmitter<vscode.Uri>();

export function activate(context: vscode.ExtensionContext) {
  const scheme = "jsoncleancompare";

  // Register a content provider that serves virtual file content
  const provider = new (class implements vscode.TextDocumentContentProvider {
    onDidChange?: vscode.Event<vscode.Uri>;
    provideTextDocumentContent(uri: vscode.Uri): string | Thenable<string> {
      return virtualFileMap.get(uri.toString()) ?? "";
    }
  })();

  provider.onDidChange = onDidChangeEmitter.event;

  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(scheme, provider)
  );

  const disposable = vscode.commands.registerCommand(
    "json-clean-compare.compareCleanedJsonTabs",
    async () => {
      const editors = vscode.window.visibleTextEditors;
      if (editors.length === 0) {
        vscode.window.showErrorMessage("Open at least 1 files to compare.");
        return;
      }

      const active = vscode.window.activeTextEditor;
      if (!active) return;

      const activeFileName = active.document.fileName;

      // Get all JSON files in the workspace
      const files = await vscode.workspace.findFiles("**/*.json");
      const potentialComparisonFiles = files.filter(
        (file) => file.path !== activeFileName
      );

      if (potentialComparisonFiles.length === 0) {
        vscode.window.showInformationMessage(
          "No JSON files found in this workspace."
        );
        return;
      }

      // Create QuickPick items
      const items = potentialComparisonFiles.map((file) => ({
        label: path.basename(file.fsPath),
        description: vscode.workspace.asRelativePath(file.fsPath),
        fileUri: file,
      }));

      // Pick the second file
      const pick = await vscode.window.showQuickPick(items, {
        placeHolder: "Select a file to compare with the current one",
      });

      if (!pick) return;

      // Ask the user which properties to exclude
      const excludeInput = await vscode.window.showInputBox({
        prompt: "Enter property names to exclude (comma-separated)",
        placeHolder: "e.g. id,timestamp,createdAt",
      });

      const config = vscode.workspace.getConfiguration("jsonCleanCompare");
      const globalExcludes = config.get<string[]>("globalExcludeKeys") ?? [];

      // Parse input into an array
      const excludedKeys = (
        excludeInput
          ? excludeInput
              .split(",")
              .map((key) => key.trim())
              .filter(Boolean)
          : []
      ).concat(globalExcludes);

      try {
        const leftUri = active.document.uri;
        const rightUri = pick.fileUri;

        // Read the original files
        const leftDoc = await vscode.workspace.openTextDocument(leftUri);
        const rightDoc = await vscode.workspace.openTextDocument(rightUri);

        const leftText = leftDoc.getText();
        const rightText = rightDoc.getText();

        // Make your in-memory modifications
        const modifiedLeft = normalizeJson(JSON.parse(leftText), excludedKeys);
        const modifiedRight = normalizeJson(
          JSON.parse(rightText),
          excludedKeys
        );

        // Create virtual URIs for the provider
        const leftVirtual = vscode.Uri.parse(
          `${scheme}:${path.basename(leftUri.fsPath)} (cleaned).json`
        );
        const rightVirtual = vscode.Uri.parse(
          `${scheme}:${path.basename(rightUri.fsPath)} (cleaned).json`
        );

        // Store virtual contents (used by provider)
        virtualFileMap.set(
          leftVirtual.toString(),
          JSON.stringify(modifiedLeft, null, 4)
        );
        virtualFileMap.set(
          rightVirtual.toString(),
          JSON.stringify(modifiedRight, null, 4)
        );
        onDidChangeEmitter.fire(leftVirtual);
        onDidChangeEmitter.fire(rightVirtual);

        vscode.commands.executeCommand(
          "vscode.diff",
          leftVirtual,
          rightVirtual,
          `Compare JSON: ${leftUri.path.split("/").pop()} ↔ ${rightUri.path
            .split("/")
            .pop()}`
        );
      } catch (err) {
        vscode.window.showErrorMessage("Invalid JSON in one of the files.");
      }
    }
  );

  context.subscriptions.push(disposable);
}
