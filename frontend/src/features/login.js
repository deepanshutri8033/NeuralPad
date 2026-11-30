import { api } from "../utils/axios"

export const login = async (token) => {
    try {
        const data = await api.post("/api/auth/login", { token })
        return data.data
    } catch (error) {
        console.error("Auth API error:", error?.response?.data || error.message);
        throw error?.response?.data?.message || error;
    }
}