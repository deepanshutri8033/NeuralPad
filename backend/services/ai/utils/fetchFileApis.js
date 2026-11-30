import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const FILE_SERVICE_URL = process.env.FILE_SERVICE_URL || "http://localhost:8003";

/**
 * Creates a new folder in the File Service
 */
export const createFolder = async ({ projectId, parentId = null, name, userId }) => {
    try {
        const { data } = await axios.post(
            `${FILE_SERVICE_URL}/create-folder`,
            { projectId, parentId, name },
            {
                headers: {
                    "x-user-id": String(userId)
                }
            }
        );
        return data;
    } catch (err) {
        const message = err.response?.data?.message || err.message;
        throw new Error(`Create folder failed: ${message}`);
    }
};

/**
 * Creates a new file with content and language in the File Service
 */
export const createFile = async ({
    projectId,
    parentId = null,
    name,
    content = "",
    language = "plaintext",
    userId
}) => {
    try {
        const { data } = await axios.post(
            `${FILE_SERVICE_URL}/create-file`,
            { projectId, parentId, name, content, language },
            {
                headers: {
                    "x-user-id": String(userId)
                }
            }
        );
        return data;
    } catch (err) {
        const message = err.response?.data?.message || err.message;
        throw new Error(`Create file failed: ${message}`);
    }
};

/**
 * Updates an existing file's name or code content
 */
export const updateFile = async ({ fileId, name, content, userId }) => {
    try {
        const payload = {};
        if (name !== undefined) payload.name = name;
        if (content !== undefined) payload.content = content;

        const { data } = await axios.post(
            `${FILE_SERVICE_URL}/update/${fileId}`,
            payload,
            {
                headers: {
                    "x-user-id": String(userId)
                }
            }
        );
        return data;
    } catch (err) {
        const message = err.response?.data?.message || err.message;
        throw new Error(`Update file failed: ${message}`);
    }
};

/**
 * Gets a single file by ID
 */
export const getFile = async ({ fileId, userId }) => {
    try {
        const { data } = await axios.get(`${FILE_SERVICE_URL}/${fileId}`, {
            headers: {
                "x-user-id": String(userId)
            }
        });
        return data;
    } catch (err) {
        const message = err.response?.data?.message || err.message;
        throw new Error(`Get file failed: ${message}`);
    }
};

/**
 * Fetches the entire project file tree
 */
export const getTree = async ({ projectId, userId }) => {
    try {
        const { data } = await axios.get(
            `${FILE_SERVICE_URL}/tree/${projectId}`,
            {
                headers: {
                    "x-user-id": String(userId)
                }
            }
        );
        return data;
    } catch (err) {
        const message = err.response?.data?.message || err.message;
        throw new Error(`Get tree failed: ${message}`);
    }
};

/**
 * Soft deletes a file or folder by ID
 */
export const deleteFile = async ({ fileId, userId }) => {
    try {
        const { data } = await axios.delete(
            `${FILE_SERVICE_URL}/${fileId}`,
            {
                headers: {
                    "x-user-id": String(userId)
                }
            }
        );
        return data;
    } catch (err) {
        const message = err.response?.data?.message || err.message;
        throw new Error(`Delete file failed: ${message}`);
    }
};