

const Header = () => {
    return (
        <header className="h-16 border-b border-white/10 bg-background px-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
                <h2 className="text-lg font-semibold">감사 현황</h2>
            </div>

            <div className="flex items-center gap-4">
                <button className="text-sm text-muted-foreground hover:text-foreground">알림</button>
                <button className="text-sm text-muted-foreground hover:text-foreground">도움말</button>
            </div>
        </header>
    );
};

export default Header;
