import net from "net";

const store = new Map();

const server = net.createServer((socket) => {
    let buffer = "";

    socket.on("data", (chunk) => {
        buffer += chunk.toString();
        
        while (buffer.length > 0) {
            // Very simple RESP array parser
            if (buffer.startsWith("*")) {
                const lines = buffer.split("\r\n");
                const numArgs = parseInt(lines[0].slice(1), 10);
                if (lines.length < numArgs * 2 + 1) {
                    // Incomplete command, wait for more data
                    return;
                }
                
                const args = [];
                for (let i = 0; i < numArgs; i++) {
                    args.push(lines[2 + i * 2]);
                }
                
                // Remove parsed command from buffer
                const consumedLength = lines.slice(0, numArgs * 2 + 1).join("\r\n").length + 2;
                buffer = buffer.slice(consumedLength);
                
                handleCommand(socket, args);
            } else {
                // Inline command fallback
                const newlineIdx = buffer.indexOf("\r\n");
                if (newlineIdx === -1) return;
                const line = buffer.slice(0, newlineIdx).trim();
                buffer = buffer.slice(newlineIdx + 2);
                const args = line.split(" ");
                handleCommand(socket, args);
            }
        }
    });

    socket.on("error", (err) => {
        // Suppress socket reset errors
    });
});

function handleCommand(socket, args) {
    if (!args || args.length === 0) return;
    const cmd = args[0].toUpperCase();

    if (cmd === "COMMAND" || cmd === "DOCS") {
        socket.write("*0\r\n");
    } else if (cmd === "INFO") {
        const info = "# Server\r\nredis_version:7.0.0\r\nredis_mode:standalone\r\n";
        socket.write(`$${Buffer.byteLength(info)}\r\n${info}\r\n`);
    } else if (cmd === "PING") {
        socket.write("+PONG\r\n");
    } else if (cmd === "SET") {
        const key = args[1];
        const val = args[2];
        store.set(key, val);
        socket.write("+OK\r\n");
    } else if (cmd === "GET") {
        const key = args[1];
        if (store.has(key)) {
            const val = store.get(key);
            socket.write(`$${Buffer.byteLength(val)}\r\n${val}\r\n`);
        } else {
            socket.write("$-1\r\n");
        }
    } else if (cmd === "DEL") {
        const key = args[1];
        const existed = store.delete(key);
        socket.write(`:${existed ? 1 : 0}\r\n`);
    } else if (cmd === "QUIT") {
        socket.write("+OK\r\n");
        socket.end();
    } else {
        socket.write("+OK\r\n");
    }
}

server.listen(6379, "127.0.0.1", () => {
    console.log("Local Redis server running on 127.0.0.1:6379");
});
