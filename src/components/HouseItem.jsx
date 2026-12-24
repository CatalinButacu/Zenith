import React from 'react';
import { Trash2 } from 'lucide-react';
import { houseStatus } from '../domain/commute';
import { STATUS_VIEW } from './statusView';

const minutesText = (travel, houseId, goalId, mode) => {
    if (!travel) return '…';
    if (travel.failed) return 'no data';
    const minutes = travel.minutes[houseId]?.[goalId];
    if (minutes == null) return 'no route';
    return `${mode === 'transit' ? '~' : ''}${minutes} min`;
};

const HouseItem = ({ house, goals, travel, mode, onRemove }) => (
    <div className="shortlist-item" style={{ borderLeft: `3px solid ${STATUS_VIEW[houseStatus(house, goals)].color}` }}>
        <div className="shortlist-info">
            <span className="listing-name">{house.name}</span>
            <ul className="house-times">
                {goals.map(goal => (
                    <li key={goal.id} title={goal.addressInput || goal.name}>
                        <span className="goal-dot" style={{ background: goal.color }} />
                        {goal.name}: {minutesText(travel, house.id, goal.id, mode)}
                    </li>
                ))}
            </ul>
        </div>
        <Trash2 size={14} className="action-icon delete" onClick={onRemove} />
    </div>
);

export default HouseItem;
