import { getTournamentListV2 } from '@/features/tournaments/server';
import { TournamentList } from '@/features/tournaments/ui';

const TournamentPage = async () => {
    const initial = await getTournamentListV2();

    return <TournamentList {...initial.data} viewerId={initial.viewerId} />;
};

export default TournamentPage;
