import React, { useMemo } from 'react';
import { GeoJSON, Marker } from 'react-leaflet';
import L from 'leaflet';
import { sharedZone } from '../domain/commute';

const IsochroneOverlay = ({ residents, onResidentDrag }) => {
    const intersectionGeoJson = useMemo(() => sharedZone(residents), [residents]);

    const getTierStyle = (feature, residentColor) => {
        return {
            fillColor: residentColor || 'var(--zone-1)',
            weight: 3,
            opacity: 0.8,
            color: residentColor || 'var(--zone-1)',
            fillOpacity: 0.15,
            className: 'isochrone-polygon'
        };
    };

    const intersectionStyle = {
        fillColor: '#10b981',
        weight: 3,
        opacity: 1,
        color: '#10b981',
        fillOpacity: 0.25,
        className: 'isochrone-polygon-intersection',
        dashArray: '5, 10'
    };

    return (
        <>
            {residents.map(r => (
                r.geoJson && r.geoJson.features.map((feature, fIdx) => (
                    <GeoJSON
                        key={`resident-${r.id}-tier-${fIdx}-${JSON.stringify(feature.geometry)}`}
                        data={feature}
                        style={() => getTierStyle(feature, r.color)}
                    />
                ))
            ))}

            {intersectionGeoJson && (
                <GeoJSON
                    key={`intersection-${JSON.stringify(intersectionGeoJson)}`}
                    data={intersectionGeoJson}
                    style={intersectionStyle}
                />
            )}

            {residents.map(r => {
                const icon = L.divIcon({
                    className: 'custom-pin-container',
                    html: `
            <div class="target-pin" style="position: relative; transform: scale(0.6); filter: drop-shadow(0 0 10px ${r.color});">
                <div class="pin-label" style="background: ${r.color}">${r.name}</div>
                <div class="pin-main" style="background: ${r.color}"></div>
            </div>
          `,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0]
                });

                return (
                    <Marker
                        key={`pin-${r.id}`}
                        position={[r.location.lat, r.location.lng]}
                        icon={icon}
                        draggable={true}
                        eventHandlers={{
                            dragend: (e) => {
                                const marker = e.target;
                                const position = marker.getLatLng();
                                if (onResidentDrag) onResidentDrag(r.id, { lat: position.lat, lng: position.lng });
                            }
                        }}
                    />
                );
            })}
        </>
    );
};

export default IsochroneOverlay;
