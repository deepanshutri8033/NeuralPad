import { graph } from "../graph/graph.js"
import { HumanMessage, AIMessage } from "@langchain/core/messages"

const buildHistory = (history) => {
    if (!Array.isArray(history)) {
        return []
    }
    const recents = history.slice(-6)
    return recents.filter((msg) => msg?.content && (msg.role === "user" || msg.role === "assistant"))
        .map((msg) => {
            if (msg.role === "user") {
                return new HumanMessage(msg.content)
            }
            return new AIMessage(msg.content)
        })
}


const sendEvent = (res, type, data) => {
    if (res.writableEnded || res.destroyed) {
        return false;
    }
    try {
        console.log(`[AI SSE] -> event: ${type}`, JSON.stringify(data || {}))
        res.write(`event: ${type}\n`)
        res.write(`data: ${JSON.stringify(data || {})}\n\n`)
        return true
    } catch (err) {
        console.log(`[AI SSE] write error: ${err}`)
        return false;
    }
}

export const chat = async (req, res) => {
    let disconnected = false;

    try {
        const { projectId, message, history = [] } = req.body;
        const userId = req.headers["x-user-id"]
        console.log(`[AI Chat] Request received -> projectId=${projectId}, userId=${userId}, message="${message}"`)

        if (!projectId) {
            return res.status(400).json({
                message: "Project ID is required"
            })
        }
        if (!message) {
            return res.status(400).json({
                message: "Message is required"
            })
        }


        res.setHeader(
            "Content-Type",
            "text/event-stream; charset=utf-8"
        );

        res.setHeader(
            "Cache-Control",
            "no-cache, no-transform"
        );

        res.setHeader(
            "Connection",
            "keep-alive"
        );
        res.setHeader(
            "X-Accel-Buffering",
            "no"
        );

        res.flushHeaders?.()


        res.once("close", () => {
            disconnected = true;
            console.log("AI Client disconnected")
        })

        sendEvent(res, "start", {
            success: true,
            message: "AI started"
        })
        const compiledGraph = graph({ projectId, userId })
        const messages = buildHistory(history)
        messages.push(
            new HumanMessage(message.trim())
        )
        const stream = await compiledGraph.stream(
            {
                messages
            }, {
            streamMode: "updates",
            recursionLimit: 40
        }
        )
        let finalMessage = ""

        for await (const chunk of stream) {
            if (disconnected) break;

            if (chunk.agent) {
                const agentMessages = chunk.agent.messages
                const last = agentMessages[agentMessages.length - 1]
                if (!last) {
                    continue
                }
                if (Array.isArray(last.tool_calls) && last.tool_calls?.length) {
                    for (const call of last.tool_calls) {
                        sendEvent(res, "tool_start", {
                            tool: call.name,
                            args: call.args || {}
                        })
                    }
                    continue
                }
                let content = ""
                if (typeof last.content === "string") {
                    content = last.content
                } else if (Array.isArray(last.content)) {
                    content = last.content
                        .filter((item) => item.type === "text")
                        .map((item) => item.text).join("")
                }
                if (content) {
                    finalMessage = content
                    sendEvent(res, "message", { content })
                }
            }
            if (chunk.tools) {
                const toolMessages = chunk.tools?.messages || []
                for (const toolMsg of toolMessages) {
                    let result = null
                    try {
                        result = typeof toolMsg.content === "string" ? JSON.parse(toolMsg.content) : toolMsg.content
                    } catch (err) {
                        result = null
                    }
                    if (result?.operation) {
                        sendEvent(res, result.operation, result)
                        continue
                    }

                    sendEvent(res, "tool_result", typeof toolMsg.content === "string" ? toolMsg.content : toolMsg.content)
                }
            }
        }

        if (!disconnected && !res.writableEnded) {
            sendEvent(res, "done", {
                success: true,
                message: finalMessage || "Done"
            })
            res.end()
        }
    } catch (error) {
        console.log("AI Stream Error:", error)
        if (disconnected) {
            return
        }
        if (res.headersSent) {
            sendEvent(res, "error", {
                success: false,
                message: error?.message || "AI request failed"
            })
            res.end()
        } else {
            res.status(500).json({
                success: false,
                message: error?.message || "AI request failed"
            })
        }
    }
}
