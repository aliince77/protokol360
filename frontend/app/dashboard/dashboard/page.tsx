"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";

export default function DashboardPage() {
    const router = useRouter();

    useEffect(() => {
        if (!isAuthenticated()) {
            router.replace("/login");
        }
    }, [router]);

    return (
        <div>
            <h1 className="text-3xl font-bold mb-6">
                Protokol360 Dashboard
            </h1>

            <p className="mb-6">
                Giriş başarılı.
            </p>

            <div className="grid grid-cols-4 gap-4">

                <div className="bg-white rounded-lg shadow p-4">
                    Toplantılar
                </div>

                <div className="bg-white rounded-lg shadow p-4">
                    Görevler
                </div>

                <div className="bg-white rounded-lg shadow p-4">
                    Geri Aramalar
                </div>

                <div className="bg-white rounded-lg shadow p-4">
                    Ajanda
                </div>

            </div>
        </div>
    );
}