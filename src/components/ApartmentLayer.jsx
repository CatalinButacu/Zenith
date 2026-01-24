import React from 'react';
import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { booleanPointInPolygon, point } from '@turf/turf';
import { Home } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

const ApartmentLayer = ({ apartments, intersectionPolygon, showOnlyInRange }) => {
    const getApartmentIcon = (isInside) => {
        const color = isInside ? '#10b981' : '#ef4444'; // Green if inside, Red if outside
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
            {apartments
                .filter(apt => {
                    if (!showOnlyInRange || !intersectionPolygon) return true;
                    try {
                        const pt = point([apt.lng, apt.lat]);
                        return booleanPointInPolygon(pt, intersectionPolygon);
                    } catch (e) {
                        return true;
                    }
                })
                .map(apt => {
                    let isInside = false;
                    if (intersectionPolygon) {
                        try {
                            const pt = point([apt.lng, apt.lat]);
                            isInside = booleanPointInPolygon(pt, intersectionPolygon);
                        } catch (e) {
                            console.error(e);
                        }
                    }

                    return (
                        <Marker
                            key={apt.id}
                            position={[apt.lat, apt.lng]}
                            icon={getApartmentIcon(isInside)}
                        >
                            <Popup className="premium-popup">
                                <div style={{ padding: '5px' }}>
                                    <h3 style={{ margin: '0 0 5px 0', fontSize: '1.1rem' }}>{apt.name}</h3>
                                    <p style={{ margin: '0', fontWeight: 'bold', color: isInside ? '#10b981' : '#ef4444' }}>
                                        {isInside ? '✅ Within Commute' : '❌ Out of Range'}
                                    </p>
                                    <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'space-between', opacity: 0.8 }}>
                                        <span>{apt.rooms} Rooms</span>
                                        <span>€{apt.price}</span>
                                    </div>
                                </div>
                            </Popup>
                        </Marker>
                    );
                })}
        </>
    );
};

export default ApartmentLayer;
