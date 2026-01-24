import React, { useEffect, useMemo } from 'react';
import { GeoJSON, Marker } from 'react-leaflet';
import L from 'leaflet';
import { intersect } from '@turf/turf';

const IsochroneOverlay = ({ residents, onIntersectionUpdate, onResidentDrag }) => {
    const intersectionGeoJson = useMemo(() => {
        const validIsochrones = residents
            .filter(r => r.geoJson && r.geoJson.features)
            .map(r => {
                const features = r.geoJson.features;
                return features[features.length - 1];
            });

        if (validIsochrones.length < 2) return null;

        try {
            let result = validIsochrones[0];
            for (let i = 1; i < validIsochrones.length; i++) {
                result = intersect(result, validIsochrones[i]);
                if (!result) break;
            }
            return result;
        } catch (e) {
            console.error('Intersection calculation error:', e);
            return null;
        }
    }, [residents]);

    useEffect(() => {
        if (onIntersectionUpdate) {
            onIntersectionUpdate(intersectionGeoJson);
        }
    }, [intersectionGeoJson, onIntersectionUpdate]);

    const getTierStyle = (feature, residentColor) => {
        return {
            fillColor: residentColor || 'var(--zone-1)',
            weight: 1.5,
            opacity: 0.6,
            color: residentColor || 'var(--zone-1)',
            fillOpacity: 0.08,
            className: 'isochrone-polygon-base'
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
            <div class="target-pin" style="position: relative; transform: scale(0.6); filter: hue-rotate(${r.id * 40}deg) drop-shadow(0 0 10px ${r.color});">
                <div class="pin-label">${r.name}</div>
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
