import * as vscode from 'vscode';
import axios from 'axios';

export class ChatPanel {
    public static currentPanel: ChatPanel | undefined;

    private readonly _panel: vscode.WebviewPanel;
    private readonly _extensionUri: vscode.Uri;
    private _disposables: vscode.Disposable[] = [];

    public static createOrShow(extensionUri: vscode.Uri) {
        const column = vscode.window.activeTextEditor
            ? vscode.window.activeTextEditor.viewColumn
            : undefined;

        if (ChatPanel.currentPanel) {
            ChatPanel.currentPanel._panel.reveal(column);
            return;
        }

        const panel = vscode.window.createWebviewPanel(
            'starcoderChat',
            'Starcoder Chat',
            column || vscode.ViewColumn.One,
            {
                enableScripts: true,
                localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')]
            }
        );

        ChatPanel.currentPanel = new ChatPanel(panel, extensionUri);
    }

    private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri) {
        this._panel = panel;
        this._extensionUri = extensionUri;

        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
        this._panel.webview.html = this._getWebviewContent();

        this._panel.webview.onDidReceiveMessage(
            async message => {
                switch (message.command) {
                    case 'sendMessage':
                        this._handleSendMessage(message.text);
                        return;
                }
            },
            null,
            this._disposables
        );
    }

    private async _handleSendMessage(message: string) {
        this._panel.webview.postMessage({ command: 'addMessage', html: `<div class="message user-message">You: ${message}</div>` });
        
        try {
            const prompt = `<|system|>\nYou are a helpful AI assistant.<|end|>\n<|user|>\n${message}<|end|>\n<|assistant|>\n`;
            const response = await axios.post('http://localhost:8000/generate', {
                inputs: prompt,
                parameters: { max_new_tokens: 250 }
            });
            const generatedText = response.data.generated_text;

            const assistantMarker = '<|assistant|>\n';
            const assistantResponseStartIndex = generatedText.lastIndexOf(assistantMarker);

            let modelResponse = generatedText;
            if (assistantResponseStartIndex !== -1) {
                const responsePart = generatedText.substring(assistantResponseStartIndex + assistantMarker.length);
                const endMarkerIndex = responsePart.indexOf('<|end|>');
                if (endMarkerIndex !== -1) {
                    modelResponse = responsePart.substring(0, endMarkerIndex).trim();
                } else {
                    modelResponse = responsePart.trim();
                }
            } else {
                modelResponse = generatedText.trim();
            }

            this._panel.webview.postMessage({ command: 'addMessage', html: `<div class="message bot-message">Starcoder: ${modelResponse}</div>` });
        } catch (error: any) {
            let errorMessage = 'An unexpected error occurred.';
            if (error.response) {
                errorMessage = `Error: ${error.response.status} ${error.response.statusText}`;
            } else if (error.request) {
                errorMessage = 'Error: Could not connect to the Starcoder model. Please ensure it is running.';
            }
            this._panel.webview.postMessage({ command: 'addMessage', html: `<div class="message error-message">${errorMessage}</div>` });
        }
    }

    public dispose() {
        ChatPanel.currentPanel = undefined;
        this._panel.dispose();
        while (this._disposables.length) {
            const x = this._disposables.pop();
            if (x) {
                x.dispose();
            }
        }
    }

    private _getWebviewContent() {
        const stylesUri = this._panel.webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'styles.css'));

        return `<!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <link href="${stylesUri}" rel="stylesheet">
                <title>Starcoder Chat</title>
            </head>
            <body>
                <div id="chat-container">
                    <div id="chat-messages"></div>
                    <div id="chat-input-container">
                        <input type="text" id="chat-input" placeholder="Ask Starcoder a question...">
                        <button id="send-button">Send</button>
                    </div>
                </div>

                <script>
                    const vscode = acquireVsCodeApi();
                    const messagesDiv = document.getElementById('chat-messages');
                    const input = document.getElementById('chat-input');
                    const sendButton = document.getElementById('send-button');

                    sendButton.addEventListener('click', sendMessage);
                    input.addEventListener('keyup', (event) => {
                        if (event.key === 'Enter') {
                            sendMessage();
                        }
                    });

                    function sendMessage() {
                        const text = input.value;
                        input.value = '';
                        vscode.postMessage({ command: 'sendMessage', text: text });
                    }

                    window.addEventListener('message', event => {
                        const message = event.data;
                        switch (message.command) {
                            case 'addMessage':
                                const messageElement = document.createElement('div');
                                messageElement.innerHTML = message.html;
                                messagesDiv.appendChild(messageElement);
                                messagesDiv.scrollTop = messagesDiv.scrollHeight;
                                break;
                        }
                    });
                </script>
            </body>
            </html>`;
    }
}
