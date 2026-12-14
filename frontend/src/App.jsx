import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    BrowserRouter,
    Routes,
    Route
} from "react-router-dom";

import Dashboard from "./pages/Dashboard";
import ProjectPage from "./pages/ProjectPage";
import { me } from "./features/me";
import { setUserData } from "./redux/userSlice";

function App() {
    const dispatch = useDispatch();
    const userData = useSelector((state) => state.user?.userData);

    useEffect(() => {
        if (userData?._id) return;

        let cancelled = false;
        const loadSession = async () => {
            const data = await me();
            if (!cancelled && data?._id) {
                dispatch(setUserData(data));
            } else if (!cancelled && data?.user?._id) {
                dispatch(setUserData(data.user));
            }
        };

        loadSession();

        return () => {
            cancelled = true;
        };
    }, [dispatch, userData?._id]);

    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route
                    path="/project/:id"
                    element={<ProjectPage />}
                />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
