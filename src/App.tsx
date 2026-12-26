import { useEffect } from "react";
import { ToastContainer } from "react-toastify";

import { AppRouter } from "./app/router/AppRouter";
import { useAppDispatch } from "./app/store/hooks";
import { fetchStrategies } from "./entities/strategy/model/strategiesThunks";
import { fetchTrades } from "./entities/trade/model/tradesThunks";

import "react-toastify/dist/ReactToastify.css";

function App() {
    const dispatch = useAppDispatch();

    useEffect(() => {
        void dispatch(fetchTrades());
        void dispatch(fetchStrategies());
    }, [dispatch]);

    return (
        <>
            <AppRouter />

            <ToastContainer
                position="top-right"
                autoClose={3000}
                newestOnTop
                theme="dark"
                limit={3}
            />
        </>
    );
}

export default App;
