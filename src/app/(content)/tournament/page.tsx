import { getTournamentListV1 } from '@/features/tournaments/server';
import { TournamentList } from '@/features/tournaments/ui';

const TournamentPage = async () => {
    const initial = await getTournamentListV1();

    return <TournamentList {...initial.data} viewerId={initial.viewerId} />;
};

export default TournamentPage;
