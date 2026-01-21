import * as vscode from 'vscode';
import { ChatPanel } from './ChatPanel';

export function activate(context: vscode.ExtensionContext) {
	console.log('"starcoder-chat" is now active!');

	let disposable = vscode.commands.registerCommand('starcoder-chat.start', () => {
		ChatPanel.createOrShow(context.extensionUri);
	});

	context.subscriptions.push(disposable);
}

export function deactivate() {}