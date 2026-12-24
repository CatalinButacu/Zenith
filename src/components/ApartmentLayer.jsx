import React from 'react';
import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { Home } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { houseStatus } from '../domain/commute';

const STATUS_VIEW = {
    inside: { color: '#10b981', label: '✅ Within Commute' },
    outside: { color: '#ef4444', label: '❌ Out of Range' },
    unknown: { color: '#94a3b8', label: '⏳ Not checked yet' }
};

const ApartmentLayer = ({ apartments, goals }) => {
    const getApartmentIcon = (color) => {
        const html = renderToStaticMarkup(
            <div style={{
                color: 'white',
                backgroundColor: color,
                padding: '8px',
                borderRadius: '50%',
                display: 'flex',
                boxShadow: `0 0 15px ${color}88`,
                border: '2px solid white'
            }}>
                <Home size={16} />
            </div>
        );

        return L.divIcon({
            html,
            className: 'apartment-marker',
            iconSize: [32, 32],
            iconAnchor: [16, 16]
        });
    };

    return (
        <>
            {apartments.map(apt => {
                const { color, label } = STATUS_VIEW[houseStatus(apt, goals)];

                return (
                    <Marker
                        key={apt.id}
                        position={[apt.lat, apt.lng]}
                        icon={getApartmentIcon(color)}
                    >
                        <Popup className="premium-popup">
                            <div style={{ padding: '5px' }}>
                                <h3 style={{ margin: '0 0 5px 0', fontSize: '1.1rem' }}>{apt.name}</h3>
                                <p style={{ margin: '0', fontWeight: 'bold', color }}>
                                    {label}
                                </p>
                            </div>
                        </Popup>
                    </Marker>
                );
            })}
        </>
    );
};

export default ApartmentLayer;
